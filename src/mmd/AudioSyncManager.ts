import { ImportedAudioTrack } from '../types';

class AudioSyncManager {
  private audioEl: HTMLAudioElement | null = null;
  private trackedAudioEls = new Set<HTMLAudioElement>();
  private activeObjectUrl: string | null = null;
  private loadSeq = 0;

  private ctx: AudioContext | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private mediaSourceConnected = false;
  private gainNode: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private lastResumeAttemptMs = 0;

  private activeTrack: ImportedAudioTrack | null = null;
  private volume = 0.85;
  private muted = false;

  private lastTimelineSeconds = 0;
  private lastSeekAtMs = 0;
  private pendingExplicitSeek = false;
  private playPending = false;

  // Procedural offline groove timer for built-in demo dances (opt-in to avoid idle background audio synthesis)
  private proceduralBeatEnabled = false;
  private grooveTimer: number | null = null;
  private grooveStep = 0;
  private bassOsc: OscillatorNode | null = null;
  private bassGain: GainNode | null = null;
  private kickOsc: OscillatorNode | null = null;
  private kickGain: GainNode | null = null;
  private readonly energyOut = { bass: 0, mid: 0, treble: 0, beat: false };

  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;

  private ensureContext(allowResume = true) {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      // 'playback' buffer sizing prevents WebAudio underrun crackles when GPU runs heavy Native DPR frames
      try {
        this.ctx = new AudioCtx({ latencyHint: 'playback' });
      } catch {
        this.ctx = new AudioCtx();
      }
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.muted ? 0 : this.volume;
      this.gainNode.connect(this.ctx.destination);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;
      this.gainNode.connect(this.analyser);
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    }
    if (allowResume && this.ctx.state === 'suspended') {
      const now = performance.now();
      if (now - this.lastResumeAttemptMs > 500) {
        this.lastResumeAttemptMs = now;
        this.ctx.resume().catch(() => {});
      }
    }
  }

  private destroyAudioElement(el: HTMLAudioElement) {
    try {
      el.loop = false;
      el.pause();
      el.currentTime = 0;
      el.srcObject = null;
      el.removeAttribute('src');
      el.load();
    } catch {
      // Ignore cleanup errors on already-disposed media elements
    }
  }

  private teardownExternalAudio() {
    this.loadSeq++;
    this.stopProceduralGroove();
    this.mediaSourceConnected = false;
    this.lastTimelineSeconds = 0;
    this.lastSeekAtMs = 0;
    this.pendingExplicitSeek = false;
    this.playPending = false;

    if (this.mediaSource) {
      try {
        this.mediaSource.disconnect();
      } catch {
        // Ignore already disconnected node
      }
      this.mediaSource = null;
    }

    if (this.audioEl) {
      this.destroyAudioElement(this.audioEl);
      this.audioEl = null;
    }

    for (const el of this.trackedAudioEls) {
      this.destroyAudioElement(el);
    }
    this.trackedAudioEls.clear();

    if (this.activeObjectUrl) {
      try {
        URL.revokeObjectURL(this.activeObjectUrl);
      } catch {
        // Ignore revoke error
      }
      this.activeObjectUrl = null;
    }

    this.activeTrack = null;
  }

  getAudioEnergy(): { bass: number; mid: number; treble: number; beat: boolean } {
    const out = this.energyOut;
    if (!this.analyser || !this.freqData) {
      if (this.grooveTimer !== null) {
        const beatNow = this.grooveStep % 2 === 0;
        out.bass = beatNow ? 0.88 : 0.42;
        out.mid = 0.5;
        out.treble = 0.4;
        out.beat = beatNow;
        return out;
      }
      out.bass = 0;
      out.mid = 0;
      out.treble = 0;
      out.beat = false;
      return out;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    let bassSum = 0;
    const bCount = Math.min(6, this.freqData.length);
    for (let i = 0; i < bCount; i++) bassSum += this.freqData[i];
    const bass = bassSum / (bCount * 255);

    let midSum = 0;
    const mCount = Math.min(18, this.freqData.length);
    for (let i = bCount; i < mCount; i++) midSum += this.freqData[i];
    const mid = midSum / (Math.max(1, mCount - bCount) * 255);

    let trebleSum = 0;
    for (let i = mCount; i < this.freqData.length; i++) trebleSum += this.freqData[i];
    const treble = trebleSum / (Math.max(1, this.freqData.length - mCount) * 255);

    out.bass = bass;
    out.mid = mid;
    out.treble = treble;
    out.beat = bass > 0.52;
    return out;
  }

  async loadAudioFile(
    source: Blob | ArrayBuffer,
    name: string,
    mimeType = 'audio/mpeg'
  ): Promise<ImportedAudioTrack> {
    // Stop & clear ANY existing song immediately BEFORE awaiting metadata so 60fps syncPlayback cannot resume old audio
    this.teardownExternalAudio();
    const mySeq = this.loadSeq;

    const blob = source instanceof Blob ? source : new Blob([source], { type: mimeType || 'audio/mpeg' });
    const url = URL.createObjectURL(blob);

    const el = new Audio();
    // Stream lazily rather than decoding the entire audio file into mobile RAM upfront
    el.preload = 'metadata';
    el.crossOrigin = 'anonymous';
    el.loop = true;
    el.src = url;
    this.trackedAudioEls.add(el);

    await new Promise<void>((resolve) => {
      let settled = false;
      let timer = 0;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        el.removeEventListener('loadedmetadata', done);
        el.removeEventListener('error', done);
        resolve();
      };
      el.addEventListener('loadedmetadata', done, { once: true });
      el.addEventListener('error', done, { once: true });
      timer = window.setTimeout(done, 1500);
    });

    // Another load/remove happened while we were decoding metadata -> abort cleanly
    if (mySeq !== this.loadSeq) {
      this.destroyAudioElement(el);
      this.trackedAudioEls.delete(el);
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
      if (this.activeTrack) return this.activeTrack;
      throw new Error('Audio load superseded.');
    }

    this.ensureContext(true);
    let connected = false;
    if (this.ctx && this.gainNode) {
      try {
        this.mediaSource = this.ctx.createMediaElementSource(el);
        this.mediaSource.connect(this.gainNode);
        connected = true;
      } catch {
        connected = false;
      }
    }
    this.mediaSourceConnected = connected;
    if (!connected) {
      el.volume = this.volume;
      el.muted = this.muted;
    }

    this.activeObjectUrl = url;
    this.audioEl = el;
    const track: ImportedAudioTrack = {
      id: `audio_${Date.now()}`,
      name,
      url,
      duration: Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0,
      isProcedural: false,
    };
    this.activeTrack = track;
    return track;
  }

  getActiveTrack(): ImportedAudioTrack | null {
    return this.activeTrack;
  }

  getActiveTrackDuration(): number {
    if (this.audioEl && Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
      return this.audioEl.duration;
    }
    return this.activeTrack?.duration ?? 0;
  }

  isProceduralBeatEnabled(): boolean {
    return this.proceduralBeatEnabled;
  }

  setProceduralBeatEnabled(enabled: boolean) {
    this.proceduralBeatEnabled = enabled;
    if (!enabled) {
      this.stopProceduralGroove();
    }
  }

  clearExternalTrack(silenceBeat = true) {
    this.teardownExternalAudio();
    if (silenceBeat) {
      this.proceduralBeatEnabled = false;
    }
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.audioEl && !this.mediaSourceConnected) {
      this.audioEl.volume = this.volume;
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.audioEl && !this.mediaSourceConnected) {
      this.audioEl.muted = muted;
    }
  }

  markExplicitSeek() {
    this.pendingExplicitSeek = true;
  }

  isExternalAudioActivelyPlaying(): boolean {
    return Boolean(
      this.audioEl &&
        this.activeTrack &&
        !this.activeTrack.isProcedural &&
        !this.audioEl.paused &&
        !this.audioEl.seeking &&
        !this.pendingExplicitSeek
    );
  }

  getExternalAudioTime(): number {
    return this.audioEl ? this.audioEl.currentTime : 0;
  }

  syncPlayback(isPlaying: boolean, timelineSeconds: number, speed: number, loopPlayback = true) {
    if (this.audioEl && this.activeTrack && !this.activeTrack.isProcedural) {
      this.stopProceduralGroove();
      this.ensureContext(isPlaying);

      if (this.audioEl.loop !== loopPlayback) {
        this.audioEl.loop = loopPlayback;
      }
      const clampedSpeed = Math.max(0.25, Math.min(2.0, speed));
      if (Math.abs(this.audioEl.playbackRate - clampedSpeed) > 0.005) {
        this.audioEl.playbackRate = clampedSpeed;
      }

      const dur =
        Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
          ? this.audioEl.duration
          : 0;
      if (dur > 0 && this.activeTrack.duration <= 0) {
        this.activeTrack.duration = dur;
      }

      const targetTime =
        dur > 0
          ? loopPlayback
            ? ((timelineSeconds % dur) + dur) % dur
            : Math.max(0, Math.min(timelineSeconds, dur))
          : Math.max(0, timelineSeconds);

      const now = performance.now();
      const timelineDelta = timelineSeconds - this.lastTimelineSeconds;
      this.lastTimelineSeconds = timelineSeconds;

      let drift = Math.abs(this.audioEl.currentTime - targetTime);
      if (loopPlayback && dur > 0) {
        drift = Math.min(drift, Math.abs(dur - drift));
      }

      // Only seek HTMLAudioElement on explicit user seeks or genuine large desync;
      // never force blocking seeks during natural loop wraps or heavy Native DPR frames!
      const isNaturalLoopWrap = loopPlayback && this.audioEl.loop && timelineDelta < 0 && drift < 0.65;
      const abruptJump = !isNaturalLoopWrap && (timelineDelta < -0.25 || timelineDelta > 1.5) && drift > 0.35;
      const hugeDesync = drift > 1.35 && now - this.lastSeekAtMs > 1200;

      if (!this.audioEl.seeking && (this.pendingExplicitSeek || abruptJump || hugeDesync)) {
        this.pendingExplicitSeek = false;
        if (drift > 0.12) {
          this.lastSeekAtMs = now;
          try {
            this.audioEl.currentTime = targetTime;
          } catch {
            // Ignore seek errors while metadata is still warming up
          }
        }
      } else if (this.pendingExplicitSeek && !this.audioEl.seeking) {
        this.pendingExplicitSeek = false;
      }

      const reachedEnd = !loopPlayback && dur > 0 && timelineSeconds >= dur - 0.04;
      if (isPlaying && !reachedEnd && this.audioEl.paused && !this.playPending) {
        this.playPending = true;
        this.audioEl
          .play()
          .catch(() => {})
          .finally(() => {
            this.playPending = false;
          });
      } else if ((!isPlaying || reachedEnd) && !this.audioEl.paused) {
        this.audioEl.pause();
      }
      return;
    }

    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (this.proceduralBeatEnabled && isPlaying && !isHidden && !this.muted && this.volume > 0.02) {
      this.startProceduralGroove(speed);
    } else {
      this.stopProceduralGroove();
    }
  }

  private teardownGrooveNodes() {
    if (this.bassOsc) {
      try {
        this.bassOsc.stop();
        this.bassOsc.disconnect();
      } catch {
        // Ignore already stopped oscillator
      }
      this.bassOsc = null;
    }
    if (this.bassGain) {
      try {
        this.bassGain.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.bassGain = null;
    }
    if (this.kickOsc) {
      try {
        this.kickOsc.stop();
        this.kickOsc.disconnect();
      } catch {
        // Ignore already stopped oscillator
      }
      this.kickOsc = null;
    }
    if (this.kickGain) {
      try {
        this.kickGain.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.kickGain = null;
    }
  }

  private ensureGrooveNodes(): boolean {
    if (!this.ctx || !this.gainNode) return false;
    if (!this.bassOsc || !this.bassGain) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      g.gain.setValueAtTime(0, this.ctx.currentTime);
      osc.connect(g);
      g.connect(this.gainNode);
      osc.start();
      this.bassOsc = osc;
      this.bassGain = g;
    }
    if (!this.kickOsc || !this.kickGain) {
      const kick = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      kick.type = 'sine';
      kg.gain.setValueAtTime(0, this.ctx.currentTime);
      kick.connect(kg);
      kg.connect(this.gainNode);
      kick.start();
      this.kickOsc = kick;
      this.kickGain = kg;
    }
    return true;
  }

  private startProceduralGroove(speed: number) {
    if (this.grooveTimer !== null) return;
    this.ensureContext(true);
    if (!this.ensureGrooveNodes()) return;

    const stepSec = Math.max(0.12, 0.25 / Math.max(0.5, speed));
    const bassNotes = [65.41, 65.41, 77.78, 87.31, 65.41, 98.0, 87.31, 77.78];
    let nextBeatTime = this.ctx ? this.ctx.currentTime + 0.02 : 0;

    const scheduleStep = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.stopProceduralGroove();
        return;
      }
      if (!this.ctx || !this.gainNode || this.muted || !this.proceduralBeatEnabled) {
        this.stopProceduralGroove();
        return;
      }
      if (!this.bassOsc || !this.bassGain || !this.kickOsc || !this.kickGain) return;

      const now = this.ctx.currentTime;
      // Recover cleanly if tab stalled or audio clock jumped far ahead
      if (nextBeatTime < now - stepSec) {
        nextBeatTime = now + 0.01;
      }
      const lookahead = 0.06;
      while (nextBeatTime <= now + lookahead) {
        const t = Math.max(now, nextBeatTime);
        const idx = this.grooveStep % bassNotes.length;

        this.bassOsc.frequency.cancelScheduledValues(t);
        this.bassOsc.frequency.setValueAtTime(bassNotes[idx], t);
        this.bassGain.gain.cancelScheduledValues(t);
        this.bassGain.gain.setValueAtTime(0.14, t);
        this.bassGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
        this.bassGain.gain.setValueAtTime(0, t + 0.19);

        if (this.grooveStep % 2 === 0) {
          this.kickOsc.frequency.cancelScheduledValues(t);
          this.kickOsc.frequency.setValueAtTime(115, t);
          this.kickOsc.frequency.exponentialRampToValueAtTime(36, t + 0.11);
          this.kickGain.gain.cancelScheduledValues(t);
          this.kickGain.gain.setValueAtTime(0.18, t);
          this.kickGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.12);
          this.kickGain.gain.setValueAtTime(0, t + 0.13);
        }

        this.grooveStep++;
        nextBeatTime += stepSec;
      }

      const delayMs = Math.max(16, Math.round((nextBeatTime - now - lookahead * 0.5) * 1000));
      this.grooveTimer = window.setTimeout(scheduleStep, delayMs);
    };

    scheduleStep();
  }

  stopProceduralGroove() {
    if (this.grooveTimer !== null) {
      window.clearTimeout(this.grooveTimer);
      this.grooveTimer = null;
    }
    this.teardownGrooveNodes();
  }

  getRecordingAudioTracks(): MediaStreamTrack[] {
    this.ensureContext(true);
    if (!this.recordDest && this.ctx && this.gainNode) {
      this.recordDest = this.ctx.createMediaStreamDestination();
      this.gainNode.connect(this.recordDest);
    }
    return this.recordDest ? this.recordDest.stream.getAudioTracks() : [];
  }
}

export const audioSyncManager = new AudioSyncManager();
