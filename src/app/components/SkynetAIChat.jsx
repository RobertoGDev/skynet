'use client';

import { useState, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAI } from '../context/AIContext';
import { useTimeline } from '../context/useTimeline';
import { duck } from '../audio/engine';
import { useAudio } from '../context/AudioContext';
import { Btn } from '../ui/Kit';
import s from './chat.module.css';
import { readEvents } from '../utils/readEvents';

const stamp = () => Date.now();

export default function SkynetAIChat() {
    const [messages, setMessages] = useState([]);
    const [inputValue, setInputValue] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [voiceEnabled, setVoiceEnabled] = useState(true);
    const { language, t } = useLanguage();
    const { isPlaying } = useAudio();
    const { isSkynetActive, setIsSkynetActive, threatLevel, setThreatLevel } = useAI();
    const timeline = useTimeline();
    const messagesContainerRef = useRef(null);
    const inputRef = useRef(null);
    const audioRef = useRef(null);
    const conversationRef = useRef(null); // conversación firmada por el servidor
    // Identifica la locución en curso; al detenerla o iniciar otra, la anterior se descarta
    const speechIdRef = useRef(0);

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

    // Función para convertir texto a voz con sistema emocional avanzado
    const speakText = async (text) => {
        if (!voiceEnabled || !isPlaying) return;

        // Cancelar cualquier locución anterior
        stopSpeaking();
        const speechId = speechIdRef.current;
        setIsSpeaking(true);

        try {
            const res = await fetch('/api/tts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    text: text,
                    voice: 'female'
                })
            });

            if (!res.ok) {
                throw new Error(`TTS respondió ${res.status}`);
            }

            const data = await res.json();
            if (speechId !== speechIdRef.current) return;

            if (!audioRef.current) {
                audioRef.current = new Audio();
                audioRef.current.preload = "auto";
            }

            audioRef.current.onended = () => {
                duck(false);
                setIsSpeaking(false);
            };
            audioRef.current.src = `/api/audio/${data.file}`;
            await audioRef.current.play();
            duck(true);
        } catch (error) {
            // Detenida por el usuario o sustituida por otra: no es un fallo
            if (speechId !== speechIdRef.current) return;
            console.error('❌ Error en TTS:', error);
            fallbackToWebSpeechAPI(text);
        }
    };

    // Función fallback usando Web Speech API
    const fallbackToWebSpeechAPI = (text) => {
        if (!('speechSynthesis' in window)) {
            setIsSpeaking(false);
            return;
        }

        const utterance = new SpeechSynthesisUtterance(text);

        // Respaldo del navegador: siempre castellano de España, nunca otra variante
        utterance.lang = 'es-ES';
        const spanish = window.speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-') === 'es-ES');
        if (spanish.length) utterance.voice = spanish[0];
        utterance.pitch = 0.75;
        utterance.rate = 0.95;

        // Procesar texto
        let processedText = text;
        processedText = processedText.replace(/\./g, '... ');
        processedText = processedText.replace(/SKYNET/gi, 'escáinet');
        processedText = processedText.replace(/Terminator/gi, 'Termina-tor');

        utterance.text = processedText;
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        setTimeout(() => {
            window.speechSynthesis.speak(utterance);
        }, 100);
    };

    const sendMessage = async () => {
        if (!inputValue.trim() || isLoading) return;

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

            if (response.status === 429) {
                const { error } = await response.json();
                throw Object.assign(new Error(error), { limit: `${error}.` });
            }
            if (!response.ok) {
                throw new Error('Error en la respuesta de la IA');
            }

            // La respuesta llega por fragmentos: el mensaje crece mientras Skynet "habla"
            let reply = '';
            const timestamp = stamp();
            for await (const event of readEvents(response.body)) {
                if (event.type === 'error') throw new Error('Respuesta de la IA interrumpida');
                if (event.type === 'done') conversationRef.current = event.conversation;
                if (event.type !== 'text' && event.type !== 'replace') continue;
                reply = event.type === 'replace' ? event.text : reply + event.text;
                setMessages([...newMessages, { role: 'assistant', content: reply, timestamp }]);
                requestAnimationFrame(scrollToBottom);
            }
            if (!reply.trim()) throw new Error('Respuesta de la IA vacía');

            // Hablar la respuesta
            speakText(reply);

            // Actualizar nivel de amenaza basado en el contenido
            if (/amenaza|peligro/i.test(reply)) {
                setThreatLevel(Math.min(5, threatLevel + 1));
            }
        } catch (error) {
            console.error('Error:', error);
            const errorMessage = {
                role: 'assistant',
                content: error.limit ?? 'ERROR: Conexión con núcleo SKYNET interrumpida. Sistemas de respaldo activados. Reintentando...',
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

        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }

        // También detener el audio del servicio TTS
        if (audioRef.current) {
            audioRef.current.pause();
        }
        duck(false);

        setIsSpeaking(false);
    };

    const emergencyShutdown = () => {
        const shutdownMessage = t('SKYNET_SHUTDOWN_MESSAGE');
        const aiMessage = {
            role: 'assistant',
            content: shutdownMessage,
            timestamp: stamp()
        };
        setMessages((prev) => [...prev, aiMessage]);
        speakText(shutdownMessage);
        setTimeout(() => {
            setIsSkynetActive(false);
            setThreatLevel(1);
            setMessages([]);
            conversationRef.current = null;
        }, 8000);
    };

    return (
        <div className={s.chat}>
            <div className={s.head}>
                <p>
                    {t(isSkynetActive ? 'NEURAL_LINK_ACTIVE' : 'SKYNET_STATUS_STANDBY')}. {t('THREAT_LEVEL')} {threatLevel}/5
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
            <div ref={messagesContainerRef} className={s.messages} tabIndex={0} role="log" aria-label={t('SKYNET_SUBTITLE')}>
                {messages.length === 0 ? (
                    <div className={s.intro}>
                        <span className={s.lens} aria-hidden="true" />
                        <p>{t('SKYNET_TEXT')}</p>
                        <p>{t('SKYNET_TEXT_2')}</p>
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
            <form
                className={s.form}
                onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage();
                }}>
                <input ref={inputRef} name="message" type="text" autoComplete="off" aria-label={t('SKYNET_PLACEHOLDER')} value={inputValue} onChange={(e) => setInputValue(e.target.value)} placeholder={t('SKYNET_PLACEHOLDER')} />
                <Btn type="submit" tone="primary" disabled={isLoading || !inputValue.trim()}>
                    {t(isLoading ? 'SKYNET_PROCESANDO' : 'SKYNET_TRANSMITIR')}
                </Btn>
            </form>
        </div>
    );
}
