// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ProviderId } from '../sync/provider';

/**
 * The cloud services, drawn here in the line style of the other icons of MatchUp (one colour, the text colour, round
 * strokes): simple shapes that recall each service, not their logos. The name of the service is always written next to it.
 */
const SHAPES: Record<ProviderId, string> = {
  // A triangle in three bands.
  'google-drive': 'M8.6 3.5h6.8l6.6 11.3-3.4 5.7H5.4L2 14.8zM8.6 3.5l6.6 11.3H22M15.4 3.5 8.8 14.8l-3.4 5.7M8.8 14.8h6.4',
  // Open boxes: two diamonds above two diamonds, and the base.
  dropbox: 'M7 3.5l5 3.1-5 3.1-5-3.1zM17 3.5l5 3.1-5 3.1-5-3.1zM7 9.7l5 3.1-5 3.1-5-3.1zM17 9.7l5 3.1-5 3.1-5-3.1zM7 17.6l5 3.1 5-3.1',
  // A cloud.
  onedrive: 'M7.2 19h10.6a4.2 4.2 0 0 0 .6-8.36A6.2 6.2 0 0 0 6.6 9.1 5 5 0 0 0 7.2 19z',
};

export function ServiceIcon({ id, size = 20 }: { id: ProviderId; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="service-icon" data-service-icon={id}>
      <path d={SHAPES[id]} />
    </svg>
  );
}
