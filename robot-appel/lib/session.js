// Protocole WebSocket d'une conversation ElevenLabs (URL signée).

export class Conversation {
  #socket;
  #rappels;
  #pret = false;
  #interrompuJusqua = -1;

  constructor(url, { ouvrirSocket = (u) => new WebSocket(u), ...rappels }) {
    this.#rappels = rappels;
    this.#socket = ouvrirSocket(url);
    this.#socket.onopen = () => this.#envoyer({ type: 'conversation_initiation_client_data' });
    this.#socket.onmessage = (m) => this.#recevoir(m.data);
    this.#socket.onclose = (e) => {
      this.#pret = false;
      this.#rappels.onFermee?.(e.code);
    };
  }

  envoyerAudio(base64) {
    if (this.#pret) this.#envoyer({ user_audio_chunk: base64 });
  }

  terminer() {
    this.#pret = false;
    this.#socket.close();
  }

  #envoyer(objet) {
    if (this.#socket.readyState === 1) this.#socket.send(JSON.stringify(objet));
  }

  #recevoir(texte) {
    let m;
    try {
      m = JSON.parse(texte);
    } catch {
      return;
    }
    const r = this.#rappels;
    switch (m.type) {
      case 'conversation_initiation_metadata': {
        const e = m.conversation_initiation_metadata_event;
        this.#pret = true;
        r.onPret?.({ id: e.conversation_id, entree: e.user_input_audio_format, sortie: e.agent_output_audio_format });
        break;
      }
      case 'ping':
        this.#envoyer({ type: 'pong', event_id: m.ping_event.event_id });
        break;
      case 'audio': {
        const e = m.audio_event;
        if (e.event_id > this.#interrompuJusqua) r.onAudio?.(e.audio_base_64, e.event_id);
        break;
      }
      case 'interruption':
        this.#interrompuJusqua = m.interruption_event.event_id;
        r.onInterruption?.(this.#interrompuJusqua);
        break;
      case 'user_transcript':
        r.onParole?.('user', m.user_transcription_event.user_transcript);
        break;
      case 'agent_response':
        r.onParole?.('agent', m.agent_response_event.agent_response);
        break;
      case 'agent_response_correction': {
        const e = m.agent_response_correction_event;
        r.onCorrection?.(e.original_agent_response, e.corrected_agent_response);
        break;
      }
      default:
    }
  }
}
