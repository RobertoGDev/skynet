'use client';

import { useState } from 'react';
import { COST } from '../../lib/game/engine.js';
import styles from './war.module.css';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function Stepper({ label, value, min = 0, max, onChange }) {
    return (
        <div className={styles.stepper} role="group" aria-label={label}>
            <span>{label}</span>
            <button type="button" aria-label={`${label} −1`} disabled={value <= min} onClick={() => onChange(value - 1)}>
                −
            </button>
            <output aria-live="polite">{value}</output>
            <button type="button" aria-label={`${label} +1`} disabled={value >= max} onClick={() => onChange(value + 1)}>
                +
            </button>
        </div>
    );
}

// Órdenes para el sector elegido. La página lo monta con key={sector.id}, así las cantidades empiezan de cero.
export default function OrderPanel({ sector, game, x, act, busy, onSelect }) {
    const [amount, setAmount] = useState(1);
    const [t800, setT800] = useState(sector.t800);
    const [hk, setHk] = useState(sector.hk);
    const at = (id) => game.sectors.find((s) => s.id === id);
    const locked = busy || game.orders < 1;

    if (sector.owner === 'resistance') {
        const fronts = sector.links.map(at).filter((s) => s.owner === 'skynet');
        return (
            <>
                <p className={styles.fact}>
                    {x.force}: <strong>{sector.force ?? x.unknown}</strong>
                    {sector.connor ? <strong className={styles.connor}>{x.connorHere}</strong> : null}
                </p>
                <button type="button" className={styles.action} disabled={locked || game.energy < COST.scan} onClick={() => act({ type: 'scan', sector: sector.id })}>
                    {x.scan} <span>{COST.scan}</span>
                </button>
                <p className={styles.hint}>{x.scanHint}</p>
                <button
                    type="button"
                    className={styles.action}
                    disabled={locked || game.energy < COST.t1000 || sector.intel < 1}
                    onClick={() => act({ type: 't1000', sector: sector.id })}>
                    {x.t1000} <span>{COST.t1000}</span>
                </button>
                <p className={styles.hint}>{x.t1000Hint}</p>
                <h3>{x.attackFrom}</h3>
                {fronts.length ? (
                    <div className={styles.targets}>
                        {fronts.map((s) => (
                            <button key={s.id} type="button" onClick={() => onSelect(s.id)}>
                                {x.names[s.id]} <span>{x.power} {s.t800 * 2 + s.hk * 4}</span>
                            </button>
                        ))}
                    </div>
                ) : (
                    <p className={styles.hint}>{x.noFront}</p>
                )}
            </>
        );
    }

    // Tras una orden la guarnición cambia: las cantidades se ajustan a lo disponible
    const send800 = clamp(t800, 0, sector.t800);
    const sendHk = clamp(hk, 0, sector.hk);
    const power = send800 * 2 + sendHk * 4;
    const maxBuild = clamp(Math.floor(game.energy / COST.t800), 1, 10);
    const count = clamp(amount, 1, maxBuild);

    const build = async (unit) => {
        if (await act({ type: 'build', sector: sector.id, unit, count })) {
            if (unit === 't800') setT800(send800 + count);
            else setHk(sendHk + count);
        }
    };

    return (
        <>
            <p className={styles.fact}>
                {x.garrison}: <strong>{sector.t800} T-800, {sector.hk} HK</strong>
            </p>
            <h3>{x.build}</h3>
            <Stepper label={x.quantity} value={count} min={1} max={maxBuild} onChange={setAmount} />
            <div className={styles.pair}>
                {['t800', 'hk'].map((unit) => (
                    <button key={unit} type="button" className={styles.action} disabled={locked || game.energy < COST[unit] * count} onClick={() => build(unit)}>
                        {count} {unit === 'hk' ? 'HK' : 'T-800'} <span>{COST[unit] * count}</span>
                    </button>
                ))}
            </div>
            <p className={styles.hint}>{x.buildHint(COST)}</p>
            <h3>{x.send}</h3>
            {sector.t800 + sector.hk > 0 ? (
                <>
                    {sector.t800 > 0 ? <Stepper label={x.sendT800} value={send800} max={sector.t800} onChange={setT800} /> : null}
                    {sector.hk > 0 ? <Stepper label={x.sendHk} value={sendHk} max={sector.hk} onChange={setHk} /> : null}
                    <div className={styles.targets}>
                        {sector.links.map(at).map((s) => {
                            const hostile = s.owner === 'resistance';
                            const theirs = s.force === null ? '?' : s.force * 2 + (s.connor ? 3 : 0);
                            return (
                                <button
                                    key={s.id}
                                    type="button"
                                    data-hostile={hostile || undefined}
                                    disabled={locked || power === 0}
                                    onClick={() => act({ type: 'move', from: sector.id, to: s.id, t800: send800, hk: sendHk })}>
                                    {hostile ? x.attack : x.move} {x.names[s.id]}
                                    <span>{hostile ? `${x.power} ${power} / ${theirs}` : null}</span>
                                </button>
                            );
                        })}
                    </div>
                </>
            ) : (
                <p className={styles.hint}>{x.noUnits}</p>
            )}
        </>
    );
}
