import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, View, Text, Pressable, StyleSheet } from "react-native";
import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
} from "react-native-webrtc";
import { useSocket } from "../context/SocketContext";
import { useLanguage } from "../context/LanguageContext";
import { useDesign } from "../theme/redesign";
import { textStyle } from "../theme/typography";
import { callApi } from "../api/call";
import { loadIceServers } from "../services/iceServers";
import {
  startCallAudioSession,
  stopCallAudioSession,
  setSpeakerphoneOn,
} from "../services/audioRouteService";
import { TURN_URL, TURN_USERNAME, TURN_CREDENTIAL } from "../config";
import Icon from "./Icon";
import {
  FailureInfo,
  MAX_OFFER_SENDS,
  OFFER_RESEND_MS,
  OutgoingIceBuffer,
  RemoteIceQueue,
  RequestAck,
  endedInfo,
  formatTimer,
  plainCandidate,
  plainSdp,
  refusalInfo,
  shouldResendOffer,
} from "../utils/supportCallLogic";

// "Call support" from the Help Center. This is NOT a new screen or a new backend: it is a sheet shown on top of the
// Help Center that speaks the support-call system the backend already has (services/supportCallService.js) — the
// same one the admin dashboard's "Support calls" page answers. Everything else is reused from the app's existing
// calling code: the shared socket, per-user TURN/STUN from /calls/ice-config, react-native-webrtc, the in-call audio
// session (earpiece/speaker), and the existing microphone-permission strings.
//
//   request -> (agent accepts) -> we create the offer -> agent answers -> audio flows peer-to-peer -> end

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
  onClose: () => void;
  /** Offered when nobody can take the call: opens Help Chat. Left out while chat is turned off in Admin. */
  onChatInstead?: () => void;
};

export default function SupportCallSheet({
  visible,
  onClose,
  onChatInstead,
}: Props) {
  const d = useDesign();
  const { t, isRTL } = useLanguage();
  const socket = useSocket();
  const align = isRTL ? "right" : "left";

  const [phase, setPhase] = useState<Phase>("idle");
  const [failure, setFailure] = useState<
    (FailureInfo & { micDenied?: boolean }) | null
  >(null);
  const [agentName, setAgentName] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [ringLeft, setRingLeft] = useState(60);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);

  const phaseRef = useRef<Phase>("idle");
  const callIdRef = useRef<string | null>(null);
  const pcRef = useRef<any>(null);
  const streamRef = useRef<any>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resendRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
    [tickRef, ringRef].forEach((r) => {
      if (r.current) clearInterval(r.current);
      r.current = null;
    });
    [resendRef, dropRef].forEach((r) => {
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

  /** Moves to the "ended" state with the right message (does not tell the server — use hangUp for that). */
  const finish = useCallback(
    (info: FailureInfo | null) => {
      releaseMedia();
      setFailure(info);
      setPhaseBoth("ended");
    },
    [releaseMedia],
  );

  /** The user ends/cancels the call: tell the server (so the agent's screen stops ringing / ends), then close. */
  const hangUp = useCallback(() => {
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
          if (phaseRef.current !== "connected") {
            setPhaseBoth("connected");
            setSeconds(0);
            if (!tickRef.current)
              tickRef.current = setInterval(
                () => setSeconds((s) => s + 1),
                1000,
              );
          }
        };
        pc.oniceconnectionstatechange = () => {
          const st = pc.iceConnectionState;
          if (st === "failed") {
            hangUpSilently("failed");
            return;
          }
          if (st === "disconnected") {
            // Often a brief wifi/cell handoff that fixes itself. Give it a few seconds before giving up.
            if (!dropRef.current)
              dropRef.current = setTimeout(
                () => hangUpSilently("failed"),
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
        if (run === runRef.current) hangUpSilently("failed");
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
        if (!answeredRef.current) hangUpSilently("failed");
      }, OFFER_RESEND_MS * 2);
    }
  };

  /** Ends the call because of a problem on our side: tells the server, shows a message, keeps the sheet open. */
  const hangUpSilently = (reason: string) => {
    const callId = callIdRef.current;
    if (callId && socket) socket.emit("support_call:end", { callId });
    callIdRef.current = null;
    finish(endedInfo(reason, phaseRef.current === "connected"));
  };

  /** Places the call. Runs each time the sheet opens. */
  const start = useCallback(async () => {
    const run = ++runRef.current;
    setFailure(null);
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
        releaseMedia();
        setFailure({ key: "", offerChat: true, micDenied: true });
        setPhaseBoth("ended");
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
    setRingLeft(ack.ringSeconds || 60);
    setPhaseBoth("ringing");
    ringRef.current = setInterval(
      () => setRingLeft((s) => Math.max(0, s - 1)),
      1000,
    );
  }, [socket, finish, releaseMedia]);

  // Open / close
  useEffect(() => {
    if (visible) {
      start();
      return;
    }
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
        if (ringRef.current) {
          clearInterval(ringRef.current);
          ringRef.current = null;
        }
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
        hangUpSilently("failed");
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

  const live = phase === "connecting" || phase === "connected";
  const title =
    phase === "requesting"
      ? t("supportCallConnecting")
      : phase === "ringing"
        ? t("supportCallRinging")
        : phase === "connecting"
          ? t("supportCallConnectingAudio")
          : phase === "connected"
            ? agentName || t("supportCallAgent")
            : failure?.micDenied
              ? t("micPermissionTitle")
              : t(failure?.title ?? "supportCallTitle");
  const sub =
    phase === "ringing"
      ? `${t("supportCallWaiting")} · ${ringLeft}s`
      : phase === "connected"
        ? `${t("connectedStatus")} · ${formatTimer(seconds)}`
        : phase === "ended"
          ? failure?.micDenied
            ? t("micPermissionBody")
            : failure?.key
              ? t(failure.key)
              : ""
          : "";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={hangUp}
      statusBarTranslucent
    >
      <View style={styles.scrim}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: d.surface, borderColor: d.border },
          ]}
          accessibilityViewIsModal
        >
          <View
            style={[
              styles.avatar,
              { backgroundColor: phase === "ended" ? d.redTint : d.tealTint },
            ]}
          >
            <Icon
              name={phase === "ended" ? "call-outline" : "call"}
              size={34}
              color={phase === "ended" ? d.red : d.teal}
            />
          </View>
          <Text
            style={[
              textStyle("h3"),
              { color: d.ink, textAlign: "center", marginTop: 14 },
            ]}
          >
            {title}
          </Text>
          {!!sub && (
            <Text
              style={[
                textStyle("bodyLarge", "regular"),
                { color: d.text2, textAlign: "center", marginTop: 6 },
              ]}
            >
              {sub}
            </Text>
          )}
          {phase === "requesting" && (
            <Text
              style={[
                textStyle("body", "regular"),
                { color: d.text2, textAlign: "center", marginTop: 4 },
              ]}
            >
              {t("supportCallMicHint")}
            </Text>
          )}

          {live && (
            <View style={[styles.controls, { flexDirection: "row" }]}>
              <Pressable
                onPress={toggleMute}
                style={[
                  styles.round,
                  { backgroundColor: muted ? d.ink : d.tealTint },
                ]}
                accessibilityRole="button"
                accessibilityLabel={muted ? t("unmuteLabel") : t("muteLabel")}
              >
                <Icon
                  name={muted ? "mic-off" : "mic"}
                  size={24}
                  color={muted ? d.surface : d.teal}
                />
              </Pressable>
              <Pressable
                onPress={hangUp}
                style={[styles.round, styles.end, { backgroundColor: d.red }]}
                accessibilityRole="button"
                accessibilityLabel={t("endCallLabel")}
              >
                <Icon
                  name="call"
                  size={28}
                  color="#fff"
                  style={{ transform: [{ rotate: "135deg" }] }}
                />
              </Pressable>
              <Pressable
                onPress={toggleSpeaker}
                style={[
                  styles.round,
                  { backgroundColor: speaker ? d.ink : d.tealTint },
                ]}
                accessibilityRole="button"
                accessibilityLabel={t("speakerLabel")}
              >
                <Icon
                  name={speaker ? "volume-high" : "volume-medium-outline"}
                  size={24}
                  color={speaker ? d.surface : d.teal}
                />
              </Pressable>
            </View>
          )}

          {(phase === "requesting" || phase === "ringing") && (
            <Pressable
              onPress={hangUp}
              style={[styles.wide, { backgroundColor: d.redTint }]}
              accessibilityRole="button"
            >
              <Text style={[textStyle("button"), { color: d.red }]}>
                {t("cancel")}
              </Text>
            </Pressable>
          )}

          {phase === "ended" && (
            <View style={{ width: "100%", gap: 10, marginTop: 20 }}>
              {failure?.offerChat && onChatInstead && (
                <Pressable
                  onPress={() => {
                    hangUp();
                    onChatInstead();
                  }}
                  style={[
                    styles.wide,
                    { backgroundColor: d.teal, marginTop: 0 },
                  ]}
                  accessibilityRole="button"
                >
                  <Icon name="chatbubbles" size={18} color="#fff" />
                  <Text style={[textStyle("button"), { color: "#fff" }]}>
                    {t("spOpenChat")}
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={hangUp}
                style={[
                  styles.wide,
                  { backgroundColor: d.tealTint, marginTop: 0 },
                ]}
                accessibilityRole="button"
              >
                <Text style={[textStyle("button"), { color: d.teal }]}>
                  {t("supportCallClose")}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(8,12,16,0.55)",
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 34,
    alignItems: "center",
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  controls: {
    gap: 22,
    marginTop: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  round: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  end: { width: 72, height: 72, borderRadius: 36 },
  wide: {
    width: "100%",
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 22,
  },
});
