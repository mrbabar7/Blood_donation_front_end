import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
} from "react-native-webrtc";
import { useSocket } from "../context/SocketContext";
import { useDesign } from "../theme/redesign";
import { useChatText } from "../i18n/chatTranslations";
import { callApi } from "../api/call";
import { loadIceServers } from "../services/iceServers";
import {
  startCallAudioSession,
  stopCallAudioSession,
  setSpeakerphoneOn,
} from "../services/audioRouteService";
import { openAppSettings } from "../services/permissionService";
import { TURN_URL, TURN_USERNAME, TURN_CREDENTIAL } from "../config";
import type { SupportState } from "../utils/supportAvailability";
import AppText from "./AppText";
import { LargeButton } from "./DesignKit";
import Icon from "./Icon";
import { SettingsNote } from "./SettingsKit";
import {
  CONNECT_MS,
  CallAction,
  CallEnd,
  MAX_OFFER_SENDS,
  MIC_DENIED,
  OFFER_RESEND_MS,
  OutgoingIceBuffer,
  RemoteIceQueue,
  RequestAck,
  actionsFor,
  endBody,
  endedInfo,
  formatTimer,
  plainCandidate,
  plainSdp,
  refusalInfo,
  shouldResendOffer,
} from "../utils/supportCallLogic";

// "Call support" from the Help Center. This is NOT a new screen or a new backend: it is shown full screen on top of the
// Help Center that speaks the support-call system the backend already has (services/supportCallService.js) — the
// same one the admin dashboard's "Support calls" page answers. Everything else is reused from the app's existing
// calling code: the shared socket, per-user TURN/STUN from /calls/ice-config, react-native-webrtc, the in-call audio
// session (earpiece/speaker), and the existing microphone-permission strings.
//
//   Start call -> request -> (agent accepts) -> we create the offer -> agent answers -> audio flows peer-to-peer -> end

type Phase =
  | "idle"
  | "requesting"
  | "ringing"
  | "connecting"
  | "connected"
  | "ended";

const ICE_FALLBACK = [
  { urls: "stun:stun.l.google.com:19302" },
  ...(TURN_URL
    ? [{ urls: TURN_URL, username: TURN_USERNAME, credential: TURN_CREDENTIAL }]
    : []),
];

type Props = {
  visible: boolean;
  /** Live from the server: a call can be started only while an agent is available. */
  state: SupportState;
  hours: string;
  onClose: () => void;
  /** Opens Help Chat. Left out while chat is turned off in Admin. */
  onChatInstead?: () => void;
};

export default function SupportCallSheet({
  visible,
  state,
  hours,
  onClose,
  onChatInstead,
}: Props) {
  const d = useDesign();
  const { t, isRTL } = useChatText();
  const insets = useSafeAreaInsets();
  // A short phone keeps the text above the buttons in view
  const short = useWindowDimensions().height < 640;
  const socket = useSocket();

  const [phase, setPhase] = useState<Phase>("idle");
  const [end, setEnd] = useState<CallEnd | null>(null);
  const [agentName, setAgentName] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [ringSeconds, setRingSeconds] = useState(60);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);

  const phaseRef = useRef<Phase>("idle");
  const callIdRef = useRef<string | null>(null);
  const pcRef = useRef<any>(null);
  const streamRef = useRef<any>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resendRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offerRef = useRef<{ type: string; sdp: string } | null>(null);
  const offerSends = useRef(0);
  const answeredRef = useRef(false);
  const runRef = useRef(0); // bumps every time the sheet opens/closes so a late async step can tell it is stale
  const iceOut = useRef(
    new OutgoingIceBuffer<ReturnType<typeof plainCandidate>>(),
  );
  const iceIn = useRef(new RemoteIceQueue<any>());

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const clearTimers = () => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    [resendRef, dropRef, connectRef].forEach((r) => {
      if (r.current) clearTimeout(r.current);
      r.current = null;
    });
  };

  /** Releases the microphone, the peer connection and the audio session. Safe to call more than once. */
  const releaseMedia = useCallback(() => {
    clearTimers();
    try {
      pcRef.current?.close();
    } catch {
      /* already closed */
    }
    pcRef.current = null;
    try {
      streamRef.current?.getTracks().forEach((tr: any) => tr.stop());
    } catch {
      /* already stopped */
    }
    streamRef.current = null;
    iceOut.current.reset();
    iceIn.current.reset();
    offerRef.current = null;
    offerSends.current = 0;
    answeredRef.current = false;
    try {
      stopCallAudioSession();
    } catch {
      /* not started */
    }
  }, []);

  /** Moves to the "ended" state with the right message (does not tell the server — use endCall for that). */
  const finish = useCallback(
    (info: CallEnd) => {
      releaseMedia();
      setEnd(info);
      setPhaseBoth("ended");
    },
    [releaseMedia],
  );

  /** Cancels the call if there is one (the agent's screen stops ringing / ends), then closes. */
  const close = useCallback(() => {
    const callId = callIdRef.current;
    if (callId && socket) {
      if (phaseRef.current === "requesting" || phaseRef.current === "ringing")
        socket.emit("support_call:cancel", { callId });
      else socket.emit("support_call:end", { callId });
    }
    callIdRef.current = null;
    runRef.current += 1;
    releaseMedia();
    setPhaseBoth("idle");
    onClose();
  }, [socket, releaseMedia, onClose]);

  /** Agent accepted: build the peer connection and send our offer. */
  const beginAudio = useCallback(
    async (name: string, run: number) => {
      const callId = callIdRef.current;
      const stream = streamRef.current;
      if (!socket || !callId || !stream) return;
      setAgentName(name || "");
      setPhaseBoth("connecting");
      connectRef.current = setTimeout(
        () => endCall("failed"),
        CONNECT_MS,
      );
      try {
        const iceServers = await loadIceServers(
          () => callApi.iceConfig(),
          ICE_FALLBACK,
        );
        if (run !== runRef.current) return;
        const pc: any = new RTCPeerConnection({ iceServers });
        pcRef.current = pc;
        stream.getTracks().forEach((track: any) => pc.addTrack(track, stream));

        pc.onicecandidate = (e: any) => {
          if (!e?.candidate) return;
          // Held until the agent has answered (see OutgoingIceBuffer) so none are lost.
          iceOut.current.push(plainCandidate(e.candidate), (c) =>
            socket.emit("support_call:ice", { callId, candidate: c }),
          );
        };
        pc.ontrack = (e: any) => {
          const track = e?.track;
          if (!track || track.kind !== "audio") return;
          track.enabled = true; // react-native-webrtc plays remote audio through the audio session by itself
        };
        // Connected only when sound can really pass; the track itself arrives earlier.
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "failed") {
            endCall("failed");
            return;
          }
          if (
            pc.connectionState !== "connected" ||
            phaseRef.current !== "connecting"
          )
            return;
          if (connectRef.current) clearTimeout(connectRef.current);
          connectRef.current = null;
          setPhaseBoth("connected");
          const since = Date.now();
          tickRef.current = setInterval(
            () => setSeconds(Math.floor((Date.now() - since) / 1000)),
            1000,
          );
        };
        pc.oniceconnectionstatechange = () => {
          const st = pc.iceConnectionState;
          if (st === "failed") {
            endCall("failed");
            return;
          }
          if (st === "disconnected") {
            // Often a brief wifi/cell handoff that fixes itself. Give it a few seconds before giving up.
            if (!dropRef.current)
              dropRef.current = setTimeout(
                () => endCall("failed"),
                15000,
              );
          } else if (st === "connected" || st === "completed") {
            if (dropRef.current) {
              clearTimeout(dropRef.current);
              dropRef.current = null;
            }
          }
        };

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: false,
        } as any);
        await pc.setLocalDescription(offer);
        if (run !== runRef.current) return;
        offerRef.current = plainSdp(pc.localDescription || offer) as {
          type: string;
          sdp: string;
        };
        sendOffer(callId);
      } catch {
        if (run === runRef.current) endCall("failed");
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [socket],
  );

  /** Sends (and, if the agent is slow to answer, re-sends) the offer — the agent's screen may not be ready for the first. */
  const sendOffer = (callId: string) => {
    if (!socket || !offerRef.current || answeredRef.current) return;
    offerSends.current += 1;
    socket.emit("support_call:offer", { callId, sdp: offerRef.current });
    if (shouldResendOffer(offerSends.current, answeredRef.current)) {
      resendRef.current = setTimeout(() => sendOffer(callId), OFFER_RESEND_MS);
    } else if (!answeredRef.current && offerSends.current >= MAX_OFFER_SENDS) {
      resendRef.current = setTimeout(() => {
        if (!answeredRef.current) endCall("failed");
      }, OFFER_RESEND_MS * 2);
    }
  };

  /** Ends the call because of a problem on our side: tells the server, shows a message, stays open. */
  const endCall = (reason: string) => {
    const callId = callIdRef.current;
    if (callId && socket) socket.emit("support_call:end", { callId });
    callIdRef.current = null;
    finish(endedInfo(reason, phaseRef.current === "connected"));
  };

  /** The user ends a connected call: shows how long it lasted. */
  const hangUp = () => endCall("ended");

  /** Places the call. */
  const start = useCallback(async () => {
    const run = ++runRef.current;
    setEnd(null);
    setAgentName("");
    setSeconds(0);
    setMuted(false);
    setSpeaker(false);
    setPhaseBoth("requesting");
    if (!socket) {
      finish(refusalInfo("error"));
      return;
    }

    // 1) Microphone first, so we never ring an agent and then discover we can't speak.
    let stream: any;
    try {
      stream = await mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        } as any,
        video: false,
      });
    } catch {
      if (run === runRef.current) {
        finish(MIC_DENIED);
      }
      return;
    }
    if (run !== runRef.current) {
      stream.getTracks().forEach((tr: any) => tr.stop());
      return;
    }
    stream.getAudioTracks().forEach((tr: any) => {
      tr.enabled = true;
    });
    streamRef.current = stream;
    try {
      startCallAudioSession();
    } catch {
      /* audio routing is best-effort */
    }

    // 2) Ask the server to ring the support team.
    const ack = await new Promise<RequestAck>((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve({ ok: false, reason: "error" });
        }
      }, 10000);
      socket.emit("support_call:request", {}, (r: RequestAck) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(r || { ok: false, reason: "error" });
      });
    });
    if (run !== runRef.current) {
      if (ack.ok && ack.callId)
        socket.emit("support_call:cancel", { callId: ack.callId });
      return;
    }
    if (!ack.ok || !ack.callId) {
      finish(refusalInfo(ack.reason));
      return;
    }

    callIdRef.current = ack.callId;
    setRingSeconds(ack.ringSeconds || 60);
    setPhaseBoth("ringing");
  }, [socket, finish]);

  // Open / close
  useEffect(() => {
    if (visible) return;
    // closed from outside (e.g. back button): make sure nothing is left running
    if (callIdRef.current && socket)
      socket.emit(
        phaseRef.current === "ringing" || phaseRef.current === "requesting"
          ? "support_call:cancel"
          : "support_call:end",
        { callId: callIdRef.current },
      );
    callIdRef.current = null;
    runRef.current += 1;
    releaseMedia();
    setPhaseBoth("idle");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Server events for this call
  useEffect(() => {
    if (!socket || !visible) return;
    const mine = (p: any) =>
      p && callIdRef.current && p.callId === callIdRef.current;

    const onAccepted = (p: any) => {
      if (mine(p) && phaseRef.current === "ringing") {
        beginAudio(p.agentName || "", runRef.current);
      }
    };
    const onAnswer = async (p: any) => {
      const pc = pcRef.current;
      if (!mine(p) || !pc || answeredRef.current || !p.sdp) return;
      answeredRef.current = true;
      if (resendRef.current) {
        clearTimeout(resendRef.current);
        resendRef.current = null;
      }
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(p.sdp));
        iceIn.current.markReady((c) => {
          pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        });
        // The agent has answered, so it is ready for our candidates.
        iceOut.current.release((c) =>
          socket.emit("support_call:ice", {
            callId: callIdRef.current,
            candidate: c,
          }),
        );
      } catch {
        endCall("failed");
      }
    };
    const onIce = (p: any) => {
      const pc = pcRef.current;
      if (!mine(p) || !p.candidate) return;
      iceIn.current.push(p.candidate, (c) => {
        pc?.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      });
    };
    const onEnded = (p: any) => {
      if (!mine(p)) return;
      callIdRef.current = null;
      finish(endedInfo(p.reason, phaseRef.current === "connected"));
    };

    socket.on("support_call:accepted", onAccepted);
    socket.on("support_call:answer", onAnswer);
    socket.on("support_call:ice", onIce);
    socket.on("support_call:ended", onEnded);
    return () => {
      socket.off("support_call:accepted", onAccepted);
      socket.off("support_call:answer", onAnswer);
      socket.off("support_call:ice", onIce);
      socket.off("support_call:ended", onEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, visible, beginAudio, finish]);

  // Leaving the screen entirely always releases the mic / audio session.
  useEffect(
    () => () => {
      runRef.current += 1;
      releaseMedia();
    },
    [releaseMedia],
  );

  // Back from the phone's settings, where the microphone may have been allowed
  const micDenied = phase === "ended" && end?.kind === "mic";
  useEffect(() => {
    if (!micDenied) return;
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") setPhaseBoth("idle");
    });
    return () => app.remove();
  }, [micDenied]);

  const toggleMute = () => {
    setMuted((m) => {
      const next = !m;
      streamRef.current?.getAudioTracks().forEach((tr: any) => {
        tr.enabled = !next;
      });
      return next;
    });
  };
  const toggleSpeaker = () =>
    setSpeaker((s) => {
      try {
        setSpeakerphoneOn(!s);
      } catch {
        /* best-effort */
      }
      return !s;
    });

  const agent = agentName || t("supportCallAgent");
  const chat = !!onChatInstead;
  const canCall = state === "available";
  // Before the call, "no agent" is known without placing one
  const nobody: CallEnd | null =
    phase !== "idle" || ["available", "checking", "unknown"].includes(state)
      ? null
      : state === "busy"
        ? { kind: "noAgent", title: "spBusy", body: "spUpdates" }
        : refusalInfo(state === "disabled" ? "disabled" : "no_agents");
  const shown = phase === "ended" ? end : nobody;
  const length = t(seconds < 60 ? "spSec" : "spMinSec", {
    m: Math.floor(seconds / 60),
    s: seconds % 60,
  });

  const icon: React.ComponentProps<typeof Icon>["name"] = !shown
    ? "headset-outline"
    : (
        {
          ended: "checkmark",
          mic: "mic-off-outline",
          noAgent: "time-outline",
          noAnswer: "time-outline",
          dropped: "cloud-offline-outline",
          failed: "cloud-offline-outline",
        } as const
      )[shown.kind];
  const good = !shown || shown.kind === "ended";
  const gap = short ? 12 : 22;
  const size = short ? 84 : 116;
  const rings = phase === "requesting" || phase === "ringing" ? 2 : phase === "connecting" ? 1 : 0;
  const title = shown
    ? t(shown.title)
    : phase === "idle"
      ? t("spCallTitle")
      : phase === "connecting"
        ? t("spAnswered", { name: agent })
        : phase === "connected"
          ? agent
          : t("supportCallRinging");
  const sub = shown
    ? t(endBody(shown, chat), { name: agent, time: length })
    : phase === "idle"
      ? t(canCall ? "spCallReady" : state === "checking" ? "spChecking" : "spUnknown")
      : phase === "connecting"
        ? t("supportCallConnectingAudio")
        : phase === "connected"
          ? `${t("supportCallAgent")} · ${t("connectedStatus")}`
          : phase === "ringing"
            ? t("supportCallWaiting")
            : "";

  const openChat = () => {
    close();
    onChatInstead?.();
  };
  const chatLabel = !shown || shown.kind === "mic" ? "spStartChat" : ["noAgent", "noAnswer"].includes(shown.kind) ? "spOpenChat" : "spContinueChat";
  const actions: Record<CallAction, { label: string; onPress: () => void; icon?: React.ComponentProps<typeof Icon>["name"] }> = {
    start: { label: "spStartCall", onPress: start, icon: "call-outline" },
    chat: { label: chatLabel, onPress: openChat },
    again: { label: "spCallAgain", onPress: start },
    settings: { label: "permOpenSettings", onPress: openAppSettings },
    done: { label: "lc2GuideDone", onPress: close },
    close: { label: "supportCallClose", onPress: close },
  };
  const idle = phase === "idle" || phase === "ended";
  const [main, second] = idle ? actionsFor(shown?.kind ?? "before", { chat, canCall }) : [];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={close}
      statusBarTranslucent
    >
      <LinearGradient
        testID={`support-call-${shown?.kind ?? phase}`}
        colors={[d.glow, d.canvas]}
        locations={[0, 0.65]}
        style={[
          styles.screen,
          {
            backgroundColor: d.canvas,
            paddingTop: insets.top + 8,
            paddingBottom: Math.max(insets.bottom, 12) + 12,
          },
        ]}
        accessibilityViewIsModal
      >
        <View style={[styles.top, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
          <View style={styles.topSide}>
            {idle ? (
              <Pressable
                onPress={close}
                style={styles.topSide}
                accessibilityRole="button"
                accessibilityLabel={t("supportCallClose")}
              >
                <Icon name="close" size={24} color={d.text2} />
              </Pressable>
            ) : null}
          </View>
          <AppText variant="body" weight="medium" style={{ flex: 1, textAlign: "center", color: d.text2 }}>
            {t("supportCallTitle")}
          </AppText>
          <View style={styles.topSide} />
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.middle}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ padding: rings * gap }}>
            {[1, 2].slice(0, rings).map((n) => (
              <View
                key={n}
                pointerEvents="none"
                style={[styles.ring, { inset: (rings - n) * gap, borderColor: d.teal, opacity: n === 1 ? 0.5 : 0.35 }]}
              />
            ))}
            <View style={[styles.circle, { width: size, height: size, backgroundColor: good ? d.surface : d.warnBg }]}>
              <Icon name={icon} size={short ? 42 : 56} color={good ? d.teal : d.warnIcon} />
            </View>
          </View>
          <View accessibilityLiveRegion="polite" style={{ alignItems: "center" }}>
            <AppText variant="h2" accessibilityRole="header" style={[styles.center, { color: d.ink, marginTop: short ? 14 : 28 }]}>
              {title}
            </AppText>
            {sub ? (
              <AppText variant="body" style={[styles.center, { color: d.text2, marginTop: 8 }]}>
                {sub}
              </AppText>
            ) : null}
          </View>
          {phase === "ringing" ? (
            <AppText variant="label" weight="regular" style={[styles.center, { color: d.text2, marginTop: 12 }]}>
              {t("spRingsFor", { n: ringSeconds })}
            </AppText>
          ) : null}
          {phase === "connected" ? (
            <View
              accessible
              accessibilityLabel={formatTimer(seconds)}
              style={[styles.timer, { backgroundColor: d.tealTint }]}
            >
              <Icon name={muted ? "mic-off-outline" : "mic-outline"} size={17} color={d.teal} />
              <AppText testID="support-call-timer" variant="bodyLarge" weight="semibold" style={{ color: d.teal }}>
                {formatTimer(seconds)}
              </AppText>
            </View>
          ) : null}
          {phase === "idle" && !shown ? (
            <SettingsNote icon="mic-outline" style={{ alignSelf: "stretch", marginTop: 20 }}>
              {t("spMicNote")}
            </SettingsNote>
          ) : null}
          {shown?.kind === "noAgent" && hours ? (
            <AppText variant="label" weight="regular" style={[styles.center, { color: d.text2, marginTop: 14 }]}>
              {`${t("hcSupportHoursLabel")}: ${hours}`}
            </AppText>
          ) : null}
        </ScrollView>

        {main ? (
          <View style={{ gap: 6 }}>
            <LargeButton
              label={t(actions[main].label)}
              onPress={actions[main].onPress}
              disabled={main === "start" && !canCall}
              icon={
                actions[main].icon ? (
                  <Icon name={actions[main].icon} size={20} color="#FFFFFF" />
                ) : undefined
              }
            />
            {second ? (
              <Pressable
                onPress={actions[second].onPress}
                accessibilityRole="button"
                style={({ pressed }) => [styles.second, { opacity: pressed ? 0.6 : 1 }]}
              >
                <AppText variant="button" style={{ color: d.teal }}>
                  {t(actions[second].label)}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={[styles.controls, { flexDirection: isRTL ? "row-reverse" : "row" }]}>
            {phase === "connected" ? (
              <>
                <RoundControl icon="mic-off-outline" label={t(muted ? "unmuteLabel" : "muteLabel")} on={muted} onPress={toggleMute} />
                <RoundControl icon="volume-high-outline" label={t("speakerLabel")} on={speaker} onPress={toggleSpeaker} />
                <RoundControl icon="call" label={t("endCallLabel")} danger turned onPress={hangUp} />
              </>
            ) : (
              <RoundControl icon="close" label={t("cancel")} danger onPress={close} />
            )}
          </View>
        )}
      </LinearGradient>
    </Modal>
  );
}

function RoundControl({ icon, label, on, danger, turned, onPress }: {
  icon: React.ComponentProps<typeof Icon>["name"];
  label: string;
  on?: boolean;
  danger?: boolean;
  /** The receiver laid down. */
  turned?: boolean;
  onPress: () => void;
}) {
  const d = useDesign();
  // The same red in dark mode, so the white icon stays clear
  const face = danger ? "#D12B45" : on ? d.teal : d.surface;
  return (
    <View style={styles.control}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={on === undefined ? undefined : { selected: on }}
        style={({ pressed }) => [
          styles.round,
          { backgroundColor: face, borderColor: danger || on ? face : d.border, opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <Icon name={icon} size={27} color={danger ? "#FFFFFF" : on ? d.surface : d.ink} style={turned ? { transform: [{ rotate: "135deg" }] } : undefined} />
      </Pressable>
      <AppText variant="label" weight="medium" importantForAccessibility="no" style={{ color: d.text2, textAlign: "center" }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20 },
  top: { alignItems: "center", minHeight: 44 },
  topSide: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  middle: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 12 },
  circle: { borderRadius: 58, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", borderWidth: 2, borderRadius: 200 },
  center: { textAlign: "center" },
  timer: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 14, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 7 },
  second: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  controls: { justifyContent: "center", gap: 12, minHeight: 104 },
  control: { width: 92, alignItems: "center", gap: 8 },
  round: { width: 66, height: 66, borderRadius: 33, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
