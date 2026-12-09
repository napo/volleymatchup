// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
interface Props { checked: boolean; onChange: (next: boolean) => void; label: string; yes: string; no: string }

/** An on/off switch. The state is the position of the knob AND the word, never the colour alone. */
export function Switch({ checked, onChange, label, yes, no }: Props) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="switch" onClick={() => onChange(!checked)}>
      <span className="switch-track" aria-hidden="true"><span className="switch-knob" /></span>
      <span>{label}</span>
      <span className="switch-state">{checked ? yes : no}</span>
    </button>
  );
}
