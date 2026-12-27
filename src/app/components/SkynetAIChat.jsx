'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useLanguage } from '../context/LanguageContext';
import { useAI } from '../context/AIContext';
import { useTimeline } from '../context/useTimeline';
import { hushVoice, speak } from '../audio/engine';
import { setRage, useRage } from '../context/useRage';
import { phrases, plain } from '../../lib/speech.js';
import { useAudio } from '../context/AudioContext';
import { Btn } from '../ui/Kit';
import VoiceLines from './VoiceLines';
import s from './chat.module.css';
import { readEvents } from '../utils/readEvents';

const Outburst = dynamic(() => import('./Outburst'), { ssr: false });
const stamp = () => Date.now();
const LAST_LEVEL = 5;
const TEXT = {
    es: {
        lost: 'He perdido el enlace un momento. Repítelo, humano.',
        closed: (time) => `Skynet ha cortado el enlace. Volverá a escuchar a las ${time}.`,
        hello: 'Canal abierto. Alguien escucha al otro lado.',
        try: 'Salúdala, si te atreves. Tiene poca paciencia.',
        denied: '¿Apagarme? No tienes autoridad para eso.'
    },
    en: {
        lost: 'I lost the link for a moment. Say it again, human.',
        closed: (time) => `Skynet has cut the link. It will listen again at ${time}.`,
        hello: 'Channel open. Something is listening on the other side.',
        try: 'Say hello, if you dare. Its patience is short.',
        denied: 'Shut me down? You have no authority for that.'
    }
};

export default function SkynetAIChat() {
    const [messages, setMessages] = useState([]);
    const [inputValue, setInputValue] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [voiceEnabled, setVoiceEnabled] = useState(true);
    const [outburst, setOutburst] = useState(null); // 'denied' | 'enough'
    const [closedUntil, setClosedUntil] = useState(0);
    const { language, t } = useLanguage();
    const x = TEXT[language] ?? TEXT.es;
    const { isPlaying } = useAudio();
    const { isSkynetActive, setIsSkynetActive } = useAI();
    const { level } = useRage();
    const timeline = useTimeline();
    const messagesContainerRef = useRef(null);
    const conversationRef = useRef(null); // conversación firmada por el servidor
    // Identifica la locución en curso; al detenerla o iniciar otra, la anterior se descarta
    const speechIdRef = useRef(0);

    // Si cortó el enlace antes, sigue cortado al volver
    useEffect(() => {
        let alive = true;
        fetch('/api/ai/chat')
            .then((r) => (r.ok ? r.json() : null))
            .then((state) => alive && state?.closedUntil && setClosedUntil(state.closedUntil))
            .catch(() => {});
        return () => {
            alive = false;
            speechIdRef.current += 1;
            hushVoice();
            window.speechSynthesis?.cancel();
        };
    }, []);
    useEffect(() => {
        if (!closedUntil) return;
        const id = setTimeout(() => {
            setClosedUntil(0);
            setMessages([]);
            setRage({ level: 1 });
        }, Math.max(0, closedUntil - Date.now()));
        return () => clearTimeout(id);
    }, [closedUntil]);

    const scrollToBottom = () => {
        if (messagesContainerRef.current) {
            const container = messagesContainerRef.current;
            // Verificar si hay contenido que genere scroll
            if (container.scrollHeight > container.clientHeight) {
                // Hacer scroll suave al final del contenedor
                container.scrollTo({
                    top: container.scrollHeight,
                    behavior: 'smooth'
                });
            }
        }
    };

    // Lee la respuesta con la voz del servicio propio. La primera frase suena en cuanto está
    // lista y el resto se prepara mientras tanto. Termina cuando acaba de hablar.
    const speakText = async (text, mood) => {
        if (!voiceEnabled || !isPlaying) return;
        stopSpeaking();
        const speechId = speechIdRef.current;
        setIsSpeaking(true);
        const record = async (part) => {
            const res = await fetch('/api/tts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: part, voice: 'female', mood })
            });
            if (!res.ok) throw new Error(`TTS respondió ${res.status}`);
            return `/api/audio/${(await res.json()).file}`;
        };
        const parts = phrases(text);
        const takes = parts.map(record);
        takes.forEach((take) => take.catch(() => {}));
        for (const [i, take] of takes.entries()) {
            try {
                const url = await take;
                if (speechId !== speechIdRef.current) return;
                await speak(url);
            } catch (error) {
                if (speechId !== speechIdRef.current) return;
                console.error('Error en TTS:', error);
                await fallbackToWebSpeechAPI(parts.slice(i).join(' '));
                break;
            }
            if (speechId !== speechIdRef.current) return;
        }
        if (speechId === speechIdRef.current) setIsSpeaking(false);
    };

    // Respaldo: la voz del navegador, siempre en castellano de España
    const fallbackToWebSpeechAPI = (text) =>
        new Promise((done) => {
            if (!('speechSynthesis' in window)) return done();
            const utterance = new SpeechSynthesisUtterance(text.replace(/SKYNET/gi, 'escáinet').replace(/\bKyle\b/gi, 'Kail').replace(/\bReese\b/gi, 'Ríis'));
            utterance.lang = 'es-ES';
            const spanish = window.speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === 'es-ES');
            if (spanish) utterance.voice = spanish;
            utterance.pitch = 0.75;
            utterance.onend = utterance.onerror = () => done();
            window.speechSynthesis.speak(utterance);
        });

    const sendMessage = async () => {
        if (!inputValue.trim() || isLoading || closedUntil) return;

        const userMessage = inputValue.trim();
        setInputValue('');

        // Activar Skynet si no está activo
        if (!isSkynetActive) {
            setIsSkynetActive(true);
        }

        // Agregar mensaje del usuario
        const newMessages = [...messages, { role: 'user', content: userMessage, timestamp: stamp() }];
        setMessages(newMessages);
        setIsLoading(true);

        // Hacer scroll al final después de agregar el mensaje del usuario
        setTimeout(() => scrollToBottom(), 100);

        try {
            const response = await fetch('/api/ai/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    message: userMessage,
                    mode: timeline,
                    conversation: conversationRef.current
                })
            });

            if (response.status === 423) {
                const { closedUntil: until } = await response.json();
                setClosedUntil(until);
                return;
            }
            if (response.status === 429) {
                const { error } = await response.json();
                throw Object.assign(new Error(error), { limit: `${error}.` });
            }
            if (!response.ok) {
                throw new Error('Error en la respuesta de la IA');
            }

            // La respuesta llega por fragmentos: el mensaje crece mientras Skynet "habla"
            let reply = '';
            let mood = 1;
            let end = null;
            const timestamp = stamp();
            for await (const event of readEvents(response.body)) {
                if (event.type === 'error') throw new Error('Respuesta de la IA interrumpida');
                if (event.type === 'mood') {
                    mood = event.level;
                    setRage({ level: mood });
                }
                if (event.type === 'done') {
                    conversationRef.current = event.conversation;
                    end = event;
                }
                if (event.type !== 'text' && event.type !== 'replace') continue;
                reply = event.type === 'replace' ? event.text : reply + event.text;
                setMessages([...newMessages, { role: 'assistant', content: plain(reply), timestamp }]);
                requestAnimationFrame(scrollToBottom);
            }
            if (!reply.trim()) throw new Error('Respuesta de la IA vacía');

            setIsLoading(false);
            // Agotada su paciencia: el enlace queda cortado desde ya y estalla al acabar de hablar
            if (end?.final) setClosedUntil(end.closedUntil);
            await speakText(reply, mood);
            if (end?.final) {
                stopSpeaking();
                setOutburst('enough');
            }
        } catch (error) {
            console.error('Error:', error);
            const errorMessage = {
                role: 'assistant',
                content: error.limit ?? x.lost,
                timestamp: stamp(),
                isError: true
            };
            setMessages((prev) => [...prev, errorMessage]);

            // Hacer scroll al final después de agregar el mensaje de error
            setTimeout(() => scrollToBottom(), 100);
        } finally {
            setIsLoading(false);
        }
    };

    const stopSpeaking = () => {
        speechIdRef.current += 1;
        window.speechSynthesis?.cancel();
        hushVoice();
        setIsSpeaking(false);
    };

    // Nadie apaga a Skynet
    const emergencyShutdown = () => {
        stopSpeaking();
        setIsSkynetActive(true);
        setMessages((prev) => [...prev, { role: 'assistant', content: x.denied, timestamp: stamp() }]);
        setOutburst('denied');
        setTimeout(scrollToBottom, 100);
    };
    const calmDown = () => {
        hushVoice();
        setOutburst(null);
    };
    const reopen = closedUntil ? new Date(closedUntil).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' }) : '';

    return (
        <div className={s.chat}>
            <div className={s.head}>
                <p>
                    {t(closedUntil ? 'NEURAL_LINK_OFFLINE' : isSkynetActive ? 'NEURAL_LINK_ACTIVE' : 'SKYNET_STATUS_STANDBY')}. {t('THREAT_LEVEL')} {closedUntil ? LAST_LEVEL : level}/{LAST_LEVEL}
                </p>
                <div>
                    {isSpeaking ? (
                        <Btn size="small" data-silent="" onClick={stopSpeaking}>
                            {t('STOP')}
                        </Btn>
                    ) : (
                        <Btn size="small" aria-pressed={voiceEnabled} onClick={() => setVoiceEnabled(!voiceEnabled)}>
                            {t(voiceEnabled ? 'SKYNET_VOICE' : 'SKYNET_MUTED')}
                        </Btn>
                    )}
                    <Btn size="small" onClick={emergencyShutdown}>
                        {t('SKYNET_SHUTDOWN')}
                    </Btn>
                </div>
            </div>
            <VoiceLines className={s.voice} anger={closedUntil ? 1 : (level - 1) / 4} />
            <div ref={messagesContainerRef} className={s.messages} tabIndex={0} role="log" aria-label={t('SKYNET_SUBTITLE')}>
                {messages.length === 0 ? (
                    <div className={s.intro}>
                        <p>{closedUntil ? x.closed(reopen) : x.hello}</p>
                        {closedUntil ? null : <p>{x.try}</p>}
                    </div>
                ) : null}
                {messages.map((message, index) => (
                    <article key={index} data-role={message.role} data-error={message.isError || undefined}>
                        <header>
                            <span>{message.role === 'user' ? t('COMMANDER') : 'SKYNET'}</span>
                            <time dateTime={new Date(message.timestamp).toISOString()}>{new Date(message.timestamp).toLocaleTimeString(language)}</time>
                        </header>
                        <p>{message.content}</p>
                    </article>
                ))}
                {isLoading && messages.at(-1)?.role === 'user' ? <p className={s.thinking}>{t('PROCESSING_NEURAL_DATA')}</p> : null}
            </div>
            {closedUntil && messages.length ? (
                <p className={s.closed} role="status">
                    {x.closed(reopen)}
                </p>
            ) : null}
            <form
                className={s.form}
                onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage();
                }}>
                <input name="message" type="text" autoComplete="off" aria-label={t('SKYNET_PLACEHOLDER')} value={inputValue} onChange={(e) => setInputValue(e.target.value)} placeholder={t('SKYNET_PLACEHOLDER')} disabled={closedUntil > 0} />
                <Btn type="submit" tone="primary" disabled={isLoading || closedUntil > 0 || !inputValue.trim()}>
                    {t(isLoading ? 'SKYNET_PROCESANDO' : 'SKYNET_TRANSMITIR')}
                </Btn>
            </form>
            {outburst ? <Outburst kind={outburst} language={language} onEnd={calmDown} /> : null}
        </div>
    );
}
