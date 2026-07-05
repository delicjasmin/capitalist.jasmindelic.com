import { Droplets, Train, Zap } from "lucide-react";

/** Lucide-react wrappers with consistent className forwarding */

export function TrainIcon({ className }: { className?: string }) {
  return <Train className={className} aria-hidden />;
}

export function BoltIcon({ className }: { className?: string }) {
  return <Zap className={className} aria-hidden />;
}

export function WaterIcon({ className }: { className?: string }) {
  return <Droplets className={className} aria-hidden />;
}

/** Original bold-poster iconography for the "Capitalist" board — no resemblance to any classic board game imagery. */

export function DiceIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="3"
        fill="currentColor"
        opacity="0.15"
      />
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="8" cy="8" r="1.5" fill="currentColor" />
      <circle cx="16" cy="8" r="1.5" fill="currentColor" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      <circle cx="8" cy="16" r="1.5" fill="currentColor" />
      <circle cx="16" cy="16" r="1.5" fill="currentColor" />
    </svg>
  );
}

/** Race flag for the PAYDAY corner. */
export function PaydayIcon({ className }: { className?: string }) {
  return (
    <svg
      fill="#000000"
      version="1.1"
      id="Capa_1"
      xmlns="http://www.w3.org/2000/svg"
      xmlnsXlink="http://www.w3.org/1999/xlink"
      width="64px"
      height="64px"
      viewBox="0 0 37.979 37.979"
      xmlSpace="preserve"
    >
      <g id="SVGRepo_bgCarrier" strokeWidth="0"></g>
      <g
        id="SVGRepo_tracerCarrier"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></g>
      <g id="SVGRepo_iconCarrier">
        <g>
          <path d="M21.553,2.322C15.45,3.435,9.956,6.693,2.608,3.406c0.096,0.333,0.189,0.667,0.283,1h-1.75L1,3.906H0l8.988,31.75h1 l-4.01-14.167h1.75c0.109,0.39,0.221,0.778,0.33,1.168C15.405,25.942,20.9,22.684,27,21.571 C25.186,15.155,23.369,8.738,21.553,2.322z M9.796,5.831c2.07-0.046,4.032-0.473,5.971-0.983c0.521,1.833,1.039,3.667,1.559,5.5 c-1.938,0.51-3.901,0.937-5.973,0.983C10.834,9.497,10.314,7.664,9.796,5.831z M5.766,20.739L1.354,5.156h1.75 c1.472,5.194,2.941,10.389,4.412,15.583H5.766z M7.173,15.991c-0.508-1.792-1.017-3.583-1.522-5.375 c2.046,0.751,3.951,1.005,5.773,0.964c0.507,1.792,1.015,3.583,1.521,5.375C11.125,16.996,9.219,16.742,7.173,15.991z M20.651,22.098c-1.938,0.511-3.9,0.937-5.972,0.982c-0.519-1.834-1.038-3.667-1.558-5.5c2.069-0.046,4.032-0.473,5.973-0.983 C19.613,18.432,20.133,20.264,20.651,22.098z M24.039,14.635c-1.729,0.375-3.414,0.889-5.121,1.337 c-0.508-1.792-1.016-3.583-1.521-5.375c1.706-0.449,3.395-0.962,5.12-1.337C23.023,11.052,23.531,12.843,24.039,14.635z M23.227,5.446c0.096,0.333,0.189,0.667,0.283,1c0.787-0.118,1.584-0.195,2.398-0.213c0.52,1.833,1.037,3.667,1.557,5.5 c-0.813,0.018-1.611,0.095-2.396,0.213c0.591,2.083,1.181,4.167,1.771,6.25c0.785-0.118,1.584-0.195,2.396-0.213 c0.521,1.833,1.039,3.667,1.56,5.5c-2.07,0.045-4.033,0.473-5.974,0.981c-0.121-0.432-0.243-0.86-0.364-1.291 c-2.018,0.529-4.008,1.15-6.068,1.525c0.217,0.766,0.434,1.529,0.649,2.293c6.101-1.113,11.597-4.371,18.94-1.086 c-1.814-6.416-3.633-12.833-5.449-19.25C29.11,5.128,26.094,5.015,23.227,5.446z M34.833,18.322 c-2.046-0.751-3.95-1.005-5.772-0.964c-0.508-1.792-1.016-3.583-1.521-5.375c1.82-0.041,3.727,0.213,5.771,0.964 C33.817,14.739,34.326,16.53,34.833,18.322z"></path>
        </g>
      </g>
    </svg>
  );
}

/** Magnifying glass over a ledger for the Audit Office corner. */
export function AuditIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect
        x="3"
        y="2.5"
        width="13"
        height="17"
        rx="1.5"
        fill="#ffffff"
        stroke="#1c1a24"
        strokeWidth="1.4"
      />
      <path
        d="M6 7h7M6 10.5h7M6 14h4"
        stroke="#1c1a24"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle
        cx="16.5"
        cy="15.5"
        r="4.5"
        fill="#38BDF8"
        stroke="#1c1a24"
        strokeWidth="1.4"
      />
      <line
        x1="19.7"
        y1="18.7"
        x2="22.5"
        y2="21.5"
        stroke="#1c1a24"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Reinforced vault door for The Vault jackpot corner. */
export function VaultIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle
        cx="12"
        cy="12"
        r="10"
        fill="#4338CA"
        stroke="#1c1a24"
        strokeWidth="1.4"
      />
      <circle
        cx="12"
        cy="12"
        r="6.2"
        fill="none"
        stroke="#F5B700"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="12" r="1.8" fill="#F5B700" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <line
          key={deg}
          x1="12"
          y1="12"
          x2={12 + 6.2 * Math.cos((deg * Math.PI) / 180)}
          y2={12 + 6.2 * Math.sin((deg * Math.PI) / 180)}
          stroke="#F5B700"
          strokeWidth="1.4"
        />
      ))}
    </svg>
  );
}

/** Barred audit cell for the Go to Jail corner — no text, reads clearly at small sizes. */
export function GoToJailIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect
        x="3"
        y="4"
        width="18"
        height="16"
        rx="1.5"
        fill="#FEE2E2"
        stroke="#1c1a24"
        strokeWidth="1.4"
      />
      {[6.5, 10, 13.5, 17].map((x) => (
        <line
          key={x}
          x1={x}
          y1="4"
          x2={x}
          y2="20"
          stroke="#1c1a24"
          strokeWidth="1.3"
        />
      ))}
      <rect
        x="8.5"
        y="13"
        width="7"
        height="7"
        rx="3.5"
        fill="#EF4444"
        stroke="#1c1a24"
        strokeWidth="1.1"
      />
      <path
        d="M10.5 15.5h3M10.5 17.5h3"
        stroke="#ffffff"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M12 4v-1.5M8 2.5h8"
        stroke="#1c1a24"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Shuffled star-burst for the Wildcard deck. */
export function WildcardIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M12 2c.6 3.4 2.2 5.9 5 7.6-2.8 1.7-4.4 4.2-5 7.6-.6-3.4-2.2-5.9-5-7.6 2.8-1.7 4.4-4.2 5-7.6z"
        fill="#F97316"
        stroke="#1c1a24"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <circle
        cx="19"
        cy="18"
        r="2.2"
        fill="#F97316"
        stroke="#1c1a24"
        strokeWidth="0.8"
      />
      <circle
        cx="4.5"
        cy="17"
        r="1.4"
        fill="#F97316"
        stroke="#1c1a24"
        strokeWidth="0.8"
      />
    </svg>
  );
}

/** Piggy-bank icon for the Bailout Fund deck. */
export function BailoutIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <ellipse
        cx="11.5"
        cy="13"
        rx="8.5"
        ry="6.5"
        fill="#EC4899"
        stroke="#1c1a24"
        strokeWidth="1.4"
      />
      <circle
        cx="18.5"
        cy="10.5"
        r="1.9"
        fill="#EC4899"
        stroke="#1c1a24"
        strokeWidth="1.2"
      />
      <rect
        x="10"
        y="4.5"
        width="3"
        height="3.2"
        rx="1"
        fill="#EC4899"
        stroke="#1c1a24"
        strokeWidth="1.1"
      />
      <circle cx="8" cy="13" r="1" fill="#1c1a24" />
      <path
        d="M4.5 17.5l-1 2.3M17 18l0.7 2.3"
        stroke="#1c1a24"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <rect
        x="10.5"
        y="10.2"
        width="2.4"
        height="0.9"
        rx="0.4"
        fill="#1c1a24"
      />
    </svg>
  );
}

/** Receipt/ticket icon for tax spaces. */
export function TaxIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M6 2.5h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z"
        fill="#ffffff"
        stroke="#1c1a24"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 7h7M8.5 10.2h7M8.5 13.4h4.5"
        stroke="#1c1a24"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
