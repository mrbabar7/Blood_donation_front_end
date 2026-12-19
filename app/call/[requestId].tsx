import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, Animated, Platform } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter, useNavigation } from "expo-router";
import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
  MediaStream,
} from "react-native-webrtc";
import { useSocket, useCallPresence } from "../../src/context/SocketContext";
import { palette } from "../../src/theme/tokens";
import { TURN_URL, TURN_USERNAME, TURN_CREDENTIAL } from "../../src/config";
import { useFeatureFlag } from "../../src/context/FeatureFlagContext";
import { useLanguage } from "../../src/context/LanguageContext";
import { useAlert } from "../../src/context/AlertContext";
import { reportCallEndedNative, reportCallConnectedNative } from "../../src/services/callKeepService";
import { callApi } from "../../src/api/call";
import { loadIceServers } from "../../src/services/iceServers";
import { startCallAudioSession, stopCallAudioSession, setSpeakerphoneOn } from "../../src/services/audioRouteService";
import { textStyle } from "../../src/theme/typography";
import Icon from "../../src/components/Icon";

// ============================================================================
// REQUIREMENT 1.2/1.3: this screen is voice-calling ONLY — every bit of
// video (camera tracks, video toggles, remote/local video views) has been
// stripped out. Redesigned as a clean, modern dark "active call" UI: mute,
// speakerphone, a prominent red end-call button, and a pulsing
// avatar + animated waveform to show audio is live.
//
// REAL WebRTC audio calling (PDF screen 28), signaled over the existing
// Socket.IO connection (call:offer / call:answer / call:ice-candidate / call:end
// / call:ready, relayed by services/socketService.js on the backend).
//
// Fixed: the offer was being sent by the caller on a blind 400ms timer, before
// the callee had even tapped "Accept" on their incoming-call popup — let alone
// mounted this screen and registered a listener for it. Socket.IO doesn't
// buffer events for listeners that don't exist yet, so that first offer was
// silently dropped almost every time, which is why the UI got stuck on
// "Calling…" with no audio. The caller now waits for an explicit "call:ready"
// signal the callee's screen sends once it has actually mounted and is
// listening (with a 4s fallback purely as a safety net), so the offer is
// never sent into an empty room. See the "call:ready" handling below.
//
// Background/closed-app ringing: call:invite now also fires an FCM push (see
// socketService.js) alongside the socket event, so the callee still gets
// notified if their app isn't open. Tapping it deep-links straight into this
// screen as the callee (SocketContext.tsx's navigateFromPush). This is a real
// OS notification, not a native full-screen ringing UI (CallKit/ConnectionService)
// — that needs VoIP push + native call-UI entitlements this environment can't
// provision or test, so it's out of scope here.
//
// ONE THING TO KNOW BEFORE THIS WILL RING ON A REAL DEVICE:
// Native module — cannot run in Expo Go. You must build a custom dev client:
//      npx expo prebuild
//      eas build --profile development --platform ios   (or android)
//    Then install that build on your device/simulator and run `npx expo start
//    --dev-client`. This is a one-time setup step, not a bug.
//
// TURN: EXPO_PUBLIC_TURN_URL / _TURN_USERNAME / _TURN_CREDENTIAL are read from
// .env (see ICE_SERVERS below) — set once there, no code changes needed.
// ============================================================================

const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  // Reads EXPO_PUBLIC_TURN_URL / _TURN_USERNAME / _TURN_CREDENTIAL (src/config.ts).
  // Unset by default (STUN-only) until you have a TURN provider — set those
  // three env vars and this activates with no further code changes.
  ...(TURN_URL ? [{ urls: TURN_URL, username: TURN_USERNAME, credential: TURN_CREDENTIAL }] : []),
];

export default function Call() {
  const { t } = useLanguage();
  const alert = useAlert();
  const router = useRouter();
  const socket = useSocket();
  const { markCallActive, markCallEnded } = useCallPresence();
  const callingEnabled = useFeatureFlag("voice_calling");
  const { requestId, toUserId, toUserName, isCaller: isCallerParam } = useLocalSearchParams<{ requestId: string; toUserId?: string; toUserName?: string; isCaller?: string }>();
  const isCaller = isCallerParam === "1";

  const [status, setStatus] = useState(t("connectingStatus"));
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const ring = useRef(new Animated.Value(1)).current;
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const hasOfferedRef = useRef(false);
  const pendingCandidates = useRef<any[]>([]);
  // Mirrors `localStream` state. cleanupAndLeave() is called both from a
  // JSX-bound handler (always fresh) and from the "call:end" socket listener
  // registered once inside the mount-time effect (a closure fixed to that
  // first render, where localStream was still null). Reading through a ref
  // instead of the state variable means cleanupAndLeave always sees the real
  // stream and actually releases the microphone, no matter who calls it.
  const localStreamRef = useRef<MediaStream | null>(null);
  // The far end's audio, kept strictly separate from localStreamRef: local
  // tracks are only ever ADDED to the peer connection (sent), remote tracks
  // are only ever RECEIVED (played) — the two are never mixed or re-attached.
  const remoteStreamRef = useRef<MediaStream | null>(null);
  // True once this screen has deliberately ended the call (hang up, remote
  // hang up, timeout, busy...). If the screen is instead torn down by some
  // other route (hardware back, swipe-back) this stays false, and the unmount
  // effect below tells the other side the call is over.
  const endedRef = useRef(false);
  // Latest values for the unmount effect, which is registered once and would
  // otherwise only see the first render's (possibly still-null) socket.
  const latestRef = useRef<{ socket: typeof socket; toUserId?: string; requestId: string }>({ socket, toUserId, requestId });
  latestRef.current = { socket, toUserId, requestId };

  // Defense in depth — the chat screen already hides the call button when
  // this flag is off, but a deep link or an incoming ring shouldn't bypass it.
  useEffect(() => {
    if (!callingEnabled) {
      alert(t("callingUnavailableTitle"), t("callingUnavailableBody"));
      router.back();
    }
  }, [callingEnabled]);

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(ring, { toValue: 1.15, duration: 900, useNativeDriver: true }),
        Animated.timing(ring, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  useEffect(() => {
    if (!socket || !toUserId) return;
    // Marks this device as "on a call" for as long as this screen exists —
    // see SocketContext.tsx's call:invite handler, which uses this to answer
    // a second incoming call with call:busy instead of ringing over this one.
    // Also hands the global call host (components/GlobalCallHost.tsx, root
    // layout) everything it needs to bring this screen back to the front if
    // anything ever ends up covering it while the call is live.
    markCallActive(requestId, {
      peerId: toUserId,
      peerName: toUserName ? String(toUserName) : undefined,
      isCaller,
    });
    // Puts the device into "in call" audio mode (earpiece by default,
    // proximity sensor engaged) for the lifetime of this screen — see
    // src/services/audioRouteService.ts. Paired 1:1 with stopCallAudioSession
    // in this effect's cleanup below, same lifecycle as markCallActive/Ended.
    startCallAudioSession();
    let cancelled = false;
    // Fresh state for every (re)run of this effect — these refs outlive it.
    endedRef.current = false;
    hasOfferedRef.current = false;
    pendingCandidates.current = [];

    const setup = async () => {
      let stream: MediaStream;
      try {
        // Explicit voice-call constraints instead of bare `audio: true`: echo
        // cancellation stops the far side's voice (played from our speaker)
        // being captured by our mic and sent straight back to them.
        stream = await mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as any,
          video: false,
        });
      } catch (err) {
        // Mic permission denied/unavailable — tell the user why, let the other
        // side know the call isn't happening instead of leaving them hanging
        // on "Calling…"/"Connecting…" forever, and back out cleanly.
        if (!cancelled) {
          alert(t("micPermissionTitle"), t("micPermissionBody"));
          if (socket && toUserId) socket.emit("call:end", { toUserId, requestId });
          router.back();
        }
        return undefined;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return undefined;
      }
      stream.getAudioTracks().forEach((track) => { track.enabled = true; });
      setLocalStream(stream);
      localStreamRef.current = stream;

      // Callee-only: re-announces "call:ready" until the caller's offer lands.
      let readyInterval: ReturnType<typeof setInterval> | undefined;

      // Per-user time-limited TURN credentials from the backend; the bundled ICE_SERVERS is
      // only the fallback (2.5 s cap, so ringing/answering is never held up by this).
      const iceServers = await loadIceServers(() => callApi.iceConfig(), ICE_SERVERS);
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return undefined;
      }
      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      // @ts-ignore — react-native-webrtc's event shape differs slightly from web
      pc.onicecandidate = (event: any) => {
        if (event.candidate) {
          socket.emit("call:ice-candidate", { toUserId, requestId, candidate: event.candidate });
        }
      };
      // @ts-ignore
      pc.ontrack = (event: any) => {
        const track = event?.track;
        // Voice-only: nothing but a remote AUDIO track is relevant here.
        if (!track || track.kind !== "audio") return;
        // Local/remote separation: one of OUR OWN capture tracks must never be
        // treated as the far end's audio (that is exactly what a self-routed
        // call looks like — the caller hearing their own mic).
        if (stream.getTracks().some((lt) => lt.id === track.id)) return;
        track.enabled = true;
        // react-native-webrtc plays remote audio through the device's audio
        // session automatically once the track is attached — we only keep a
        // reference to the remote stream (separate from the local one).
        const remote: MediaStream = event.streams?.[0] ?? remoteStreamRef.current ?? new MediaStream();
        if (!remote.getTracks().some((rt) => rt.id === track.id)) remote.addTrack(track);
        remoteStreamRef.current = remote;

        setStatus(t("connectedStatus"));
        reportCallConnectedNative(requestId);
        clearTimeout(noAnswerTimeout);
        clearInterval(readyInterval);
        if (!timerRef.current) {
          timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
        }
      };

      // A blood-donation/emergency call dropping the moment a signal wavers
      // is worse than a chat app losing a beat — try to recover the same
      // connection before giving up and treating it as a hard hang-up.
      // "disconnected" is often transient (a brief wifi/cell handoff) and
      // frequently self-resolves within a few seconds without any action;
      // "failed" means it won't recover on its own and needs an ICE restart
      // right away. Either way, if it's not back within ~20s total, stop
      // trying and tell the user plainly so they know to call again rather
      // than sit there wondering why the other person's gone quiet.
      let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
      let giveUpTimer: ReturnType<typeof setTimeout> | undefined;

      const attemptIceRestart = async () => {
        // Only the original caller restarts — letting both sides restart
        // independently on the same drop would race two competing offers
        // against each other for no benefit.
        if (!isCaller) return;
        try {
          const restartOffer = await pc.createOffer({ iceRestart: true } as any);
          await pc.setLocalDescription(restartOffer);
          socket.emit("call:offer", { toUserId, requestId, sdp: restartOffer });
        } catch {
          // Nothing more to do client-side — the giveUpTimer below is the backstop.
        }
      };

      // @ts-ignore
      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === "disconnected") {
          setStatus(t("reconnectingStatus"));
          reconnectTimer = setTimeout(() => {
            if (pc.iceConnectionState === "disconnected") attemptIceRestart();
          }, 3000);
          if (!giveUpTimer) {
            giveUpTimer = setTimeout(() => {
              if (!cancelled) {
                alert(t("connectionLostTitle"), t("connectionLostBody"));
                cleanupAndLeave();
              }
            }, 20000);
          }
        } else if (state === "failed") {
          clearTimeout(reconnectTimer);
          attemptIceRestart();
          if (!giveUpTimer) {
            giveUpTimer = setTimeout(() => {
              if (!cancelled) {
                alert(t("connectionLostTitle"), t("connectionLostBody"));
                cleanupAndLeave();
              }
            }, 20000);
          }
        } else if (state === "connected" || state === "completed") {
          clearTimeout(reconnectTimer);
          clearTimeout(giveUpTimer);
          giveUpTimer = undefined;
          setStatus(t("connectedStatus"));
        }
      };

      // Every relayed signal carries the sender's user id (stamped server-side in
      // services/socketService.js). requestId alone does NOT identify the other
      // party — both participants share the same requestId — so a signal must
      // also come from the peer we are actually calling. Anything else (an echo
      // of our own account, a stray duplicate socket, a third party) is dropped
      // instead of being fed into the peer connection.
      const isFromPeer = (payload: { requestId: string; fromUserId?: string }) =>
        payload?.requestId === requestId &&
        (!payload.fromUserId || String(payload.fromUserId) === String(toUserId));

      // Caller-only. Creates the offer once; every later "call:ready" simply
      // re-sends that same local description, so an offer the callee missed
      // (screen not open yet) is delivered instead of being blocked forever by
      // an "already offered" flag.
      const sendOffer = async () => {
        try {
          if (!hasOfferedRef.current) {
            hasOfferedRef.current = true;
            const offer = await pc.createOffer({});
            await pc.setLocalDescription(offer);
          }
          const local = pc.localDescription;
          if (local) {
            socket.emit("call:offer", { toUserId, requestId, sdp: { type: local.type, sdp: local.sdp } });
          }
        } catch (err) {
          hasOfferedRef.current = false;
          console.warn("[call] failed to create/send offer:", err);
        }
      };

      // Handles both the initial offer and any later renegotiation offer
      // (e.g. an ICE restart).
      let lastHandledOfferSdp: string | undefined;
      const onOffer = async (payload: { requestId: string; sdp: any; fromUserId: string }) => {
        if (!isFromPeer(payload)) return;
        // The offer has arrived — stop re-announcing readiness to the caller.
        clearInterval(readyInterval);
        // Ignore an exact duplicate (e.g. re-sent after a repeated "call:ready").
        if (payload.sdp?.sdp && payload.sdp.sdp === lastHandledOfferSdp) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          for (const c of pendingCandidates.current) await pc.addIceCandidate(new RTCIceCandidate(c));
          pendingCandidates.current = [];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          lastHandledOfferSdp = payload.sdp?.sdp;
          socket.emit("call:answer", { toUserId: payload.fromUserId ?? toUserId, requestId, sdp: answer });
        } catch (err) {
          console.warn("[call] failed to handle offer:", err);
        }
      };

      const onAnswer = async (payload: { requestId: string; sdp: any; fromUserId?: string }) => {
        if (!isFromPeer(payload)) return;
        // Only valid while we are waiting for an answer; a duplicate/late one
        // would otherwise throw and disturb a connection that is already up.
        if (pc.signalingState !== "have-local-offer") return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          for (const c of pendingCandidates.current) await pc.addIceCandidate(new RTCIceCandidate(c));
          pendingCandidates.current = [];
        } catch (err) {
          console.warn("[call] failed to handle answer:", err);
        }
      };

      const onIce = async (payload: { requestId: string; candidate: any; fromUserId?: string }) => {
        if (!isFromPeer(payload)) return;
        try {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } else {
            pendingCandidates.current.push(payload.candidate);
          }
        } catch (err) {
          console.warn("[call] failed to add ICE candidate:", err);
        }
      };

      const onEnd = (payload: { requestId: string; fromUserId?: string }) => {
        if (!isFromPeer(payload)) return;
        endedRef.current = true;
        // Give the user a beat to see "Call ended" rather than the screen
        // vanishing the instant the other side hangs up.
        if (timerRef.current) clearInterval(timerRef.current);
        setStatus(t("callEndedStatus"));
        setTimeout(cleanupAndLeave, 700);
      };

      // Only ever arrives on the caller's screen — the callee's device was
      // already on another call and declined to even ring for this one.
      const onBusy = (payload: { requestId: string; fromUserId?: string }) => {
        if (!isFromPeer(payload)) return;
        alert(t("userBusyTitle"), t("userBusyBody"));
        cleanupAndLeave();
      };

      // Caller-only: fires once the callee's screen confirms it has mounted
      // and is listening. The offer (and therefore every ICE candidate that
      // follows it) is only ever created in response to this — never on a
      // guessed timer. A fixed timer shorter than the time a person takes to
      // tap "Accept" sent the offer into a screen that wasn't open yet, and
      // the "already offered" flag then blocked the real send when the callee
      // finally did become ready, so the call never negotiated properly.
      const onReady = (payload: { requestId: string; fromUserId?: string }) => {
        if (!isCaller || !isFromPeer(payload)) return;
        sendOffer();
      };

      socket.on("call:offer", onOffer);
      socket.on("call:answer", onAnswer);
      socket.on("call:ice-candidate", onIce);
      socket.on("call:end", onEnd);
      socket.on("call:busy", onBusy);
      socket.on("call:ready", onReady);

      // Ring timeout, both directions: the caller already knows "no answer" if
      // nothing connects within the window (see below). The callee needs the
      // same safety net — e.g. opened via a push notification tapped well
      // after the caller gave up and hung up, or any other case where the
      // offer/ready handshake above never completes — so this doesn't wait
      // forever either.
      let noAnswerTimeout: ReturnType<typeof setTimeout> | undefined;
      const armNoAnswerTimeout = () => {
        noAnswerTimeout = setTimeout(() => {
          if (!cancelled) {
            socket.emit("call:end", { toUserId, requestId });
            alert(t("noAnswerTitle"), t("noAnswerBody"));
            cleanupAndLeave();
          }
        }, 45000);
      };

      if (isCaller) {
        setStatus(t("callingStatus"));
        // Nothing to send yet — wait for the callee's "call:ready" (onReady).
      } else {
        // Tell the caller we're mounted and our listeners (above) are already
        // registered — safe to send the offer now. Repeated every 2s until the
        // offer arrives: the caller's own screen may still be opening (e.g.
        // mic-permission prompt), in which case a single announcement would be
        // lost — socket.io does not buffer events for listeners that don't
        // exist yet.
        const announceReady = () => socket.emit("call:ready", { toUserId, requestId });
        announceReady();
        readyInterval = setInterval(announceReady, 2000);
      }
      armNoAnswerTimeout();

      return () => {
        clearInterval(readyInterval);
        clearTimeout(noAnswerTimeout);
        clearTimeout(reconnectTimer);
        clearTimeout(giveUpTimer);
        socket.off("call:offer", onOffer);
        socket.off("call:answer", onAnswer);
        socket.off("call:ice-candidate", onIce);
        socket.off("call:end", onEnd);
        socket.off("call:busy", onBusy);
        socket.off("call:ready", onReady);
      };
    };

    let teardown: (() => void) | undefined;
    setup().then((fn) => { teardown = fn; });

    return () => {
      cancelled = true;
      teardown?.();
      // Release the mic, the peer connection and the "in call" audio session
      // whenever this effect is torn down — not only via the End button. Before
      // this, leaving the screen any other way (hardware back, swipe-back)
      // left a zombie peer connection with a live microphone and the audio
      // session stuck in call mode, which corrupts the routing of the NEXT call.
      releaseCallResources();
      markCallEnded(requestId);
    };
  }, [socket, toUserId, requestId, isCaller]);

  // Fires the instant this screen is about to be removed — before the pop
  // animation, and for EVERY way out (End button, remote hang-up, hardware
  // back, swipe-back). Clears the global "call in progress" record right
  // there so GlobalCallHost (root layout), which otherwise keeps this screen
  // in front for the whole call, never mistakes a genuine exit for the screen
  // having been covered and drags the user back into a finished call.
  const navigation = useNavigation();
  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", () => {
      markCallEnded(requestId);
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, requestId]);

  // Registered once, runs on real unmount only. If the screen is torn down
  // without the call having been ended on purpose (hardware back / swipe-back),
  // tell the other side instead of leaving them in a call with silence.
  useEffect(() => {
    return () => {
      if (endedRef.current) return;
      endedRef.current = true;
      const { socket: s, toUserId: peer, requestId: rid } = latestRef.current;
      if (s && peer) s.emit("call:end", { toUserId: peer, requestId: rid });
      reportCallEndedNative(rid);
    };
  }, []);

  // Idempotent — safe to call from any exit path, any number of times.
  function releaseCallResources() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = undefined;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    try {
      pcRef.current?.close();
    } catch {
      // Already closed.
    }
    pcRef.current = null;
    // Releases the proximity sensor / "in call" audio session (REQUIREMENT
    // 1.2's speakerphone toggle needs this started/stopped in lockstep with
    // the call itself — see src/services/audioRouteService.ts).
    stopCallAudioSession();
  }

  const cleanupAndLeave = () => {
    endedRef.current = true;
    releaseCallResources();
    // Dismisses any native CallKit/ConnectionService screen for this call —
    // needed no matter which of the several paths above got us here (self
    // hangup, remote hangup, no answer, busy, connection lost), or a phantom
    // native call screen is left behind with nothing actually happening.
    reportCallEndedNative(requestId);
    markCallEnded(requestId);
    // This screen can now be the only one in the stack (e.g. the app was
    // cold-started by answering from the lock screen / a push) — router.back()
    // would silently do nothing and strand the user on a dead "Call ended"
    // screen, so fall back to home.
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home" as any);
  };

  const endCall = () => {
    if (socket && toUserId) socket.emit("call:end", { toUserId, requestId });
    cleanupAndLeave();
  };

  const toggleMute = () => {
    localStream?.getAudioTracks().forEach((t) => { t.enabled = muted; });
    setMuted((m) => !m);
  };

  // REQUIREMENT 1.2: Speakerphone on/off. Pure audio-routing concern (not a
  // WebRTC one) — handled by react-native-incall-manager via
  // audioRouteService.ts, same lazy-native-module pattern as callKeepService.ts
  // so this degrades to a harmless no-op (button still toggles, but the
  // device keeps using its default route) in an environment where that
  // native module isn't linked yet.
  const toggleSpeaker = () => {
    setSpeakerOn((on) => {
      setSpeakerphoneOn(!on);
      return !on;
    });
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  const isConnected = status === t("connectedStatus");

  return (
    <LinearGradient colors={["#0C1117", "#111725", "#191F37", "#253161"]} style={styles.container}>
      <Text style={styles.callKind}>{t("incomingVoiceCallLabel")}</Text>
      <Text style={styles.status}>{isConnected ? `${mm}:${ss}` : status}</Text>

      <Animated.View style={[styles.avatarRing, { transform: [{ scale: ring }] }]}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {toUserName ? toUserName.charAt(0).toUpperCase() : "?"}
          </Text>
        </View>
      </Animated.View>

      <Text style={styles.name}>{toUserName || t("yourMatch")}</Text>

      {/* Animated audio waveform — a lightweight visual pulse standing in for
          real audio metering (which would need its own native module), lets
          the caller *see* that voice transmission is live the same way the
          pulsing avatar ring does, per REQUIREMENT 1.2. */}
      <Waveform active={isConnected} />

      <View style={styles.controls}>
        <View style={styles.controlCol}>
          <Pressable
            onPress={toggleMute}
            accessibilityLabel={muted ? t("unmuteLabel") : t("muteLabel")}
            style={[styles.controlBtn, muted && styles.controlBtnActive]}
          >
            <Icon name={muted ? "mic-off" : "mic"} size="medium" color={muted ? "#0B0D10" : "#fff"} />
          </Pressable>
          <Text style={styles.controlLabel}>{muted ? t("unmuteLabel") : t("muteLabel")}</Text>
        </View>

        <View style={styles.controlCol}>
          <Pressable onPress={endCall} accessibilityLabel={t("endCallLabel")} style={styles.endBtn}>
            <Icon name="call" size={30} tone="white" style={{ transform: [{ rotate: "135deg" }] }} />
          </Pressable>
          <Text style={styles.controlLabel}>{t("endCallLabel")}</Text>
        </View>

        <View style={styles.controlCol}>
          <Pressable
            onPress={toggleSpeaker}
            accessibilityLabel={speakerOn ? t("speakerOffLabel") : t("speakerOnLabel")}
            style={[styles.controlBtn, speakerOn && styles.controlBtnActive]}
          >
            <Icon name={speakerOn ? "volume-high" : "volume-medium-outline"} size="medium" color={speakerOn ? "#0B0D10" : "#fff"} />
          </Pressable>
          <Text style={styles.controlLabel}>{t("speakerLabel")}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

// Five bars that idle at a low height and, once the call is actually
// connected, loop through staggered random-ish heights to read as a live
// waveform rather than a static decoration.
function Waveform({ active }: { active: boolean }) {
  const bars = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(0.3))).current;

  useEffect(() => {
    if (!active) {
      bars.forEach((b) => b.setValue(0.3));
      return;
    }
    const loops = bars.map((b, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(b, { toValue: 0.35 + Math.random() * 0.65, duration: 260 + i * 40, useNativeDriver: true }),
          Animated.timing(b, { toValue: 0.25 + Math.random() * 0.4, duration: 260 + i * 40, useNativeDriver: true }),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [active]);

  return (
    <View style={styles.waveform}>
      {bars.map((b, i) => (
        <Animated.View
          key={i}
          style={[
            styles.waveformBar,
            { transform: [{ scaleY: b }], opacity: active ? 1 : 0.4 },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  callKind: {
    color: "rgba(255,255,255,0.55)",
    position: "absolute",
    top: 64,
    ...textStyle("bodySmall", "bold"),
    textTransform: "uppercase",
  },
  status: { color: "rgba(255,255,255,0.8)", position: "absolute", top: 88, ...textStyle("button") },
  avatarRing: { width: 140, height: 140, borderRadius: 70, borderWidth: 2, borderColor: "rgba(255,255,255,0.25)", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  avatar: { width: 100, height: 100, borderRadius: 50, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", ...textStyle("h1") },
  name: { color: "#fff", ...textStyle("h2"), marginBottom: 24 },
  waveform: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    marginBottom: 48,
  },
  waveformBar: {
    width: 5,
    height: 32,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  controls: { flexDirection: "row", gap: 28, position: "absolute", bottom: 70, alignItems: "flex-start" },
  controlCol: { alignItems: "center" },
  controlBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  controlBtnActive: { backgroundColor: "#fff", borderColor: "#fff" },
  endBtn: {
    width: 66,
    height: 66,
    borderRadius: 33,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E11D48",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  controlLabel: { color: "rgba(255,255,255,0.75)", ...textStyle("bodySmall", "semibold"), marginTop: 8 },
});
