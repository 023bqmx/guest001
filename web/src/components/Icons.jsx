const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const Svg = ({ size = 24, children, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...P} {...rest}>{children}</svg>
);
export const IconHome = (p) => <Svg {...p}><path d="M4 11.5 12 5l8 6.5" /><path d="M6 10v9h4.5v-5h3v5H18v-9" /></Svg>;
export const IconDeposit = (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7.5v8M8.5 12.5 12 16l3.5-3.5" /></Svg>;
export const IconTransfer = (p) => <Svg {...p}><path d="M5 8.5h13M14.5 5 18 8.5 14.5 12" /><path d="M19 15.5H6M9.5 12 6 15.5 9.5 19" /></Svg>;
export const IconHistory = (p) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>;
export const IconLogout = (p) => <Svg {...p}><path d="M14 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8" /><path d="M10 12h10M16.5 8.5 20 12l-3.5 3.5" /></Svg>;
export const IconCopy = (p) => <Svg {...p}><rect x="8" y="8" width="12" height="12" rx="3" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></Svg>;
export const IconDatabase = (p) => <Svg {...p}><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></Svg>;
export const IconWallet = (p) => <Svg {...p}><rect x="3.5" y="5.5" width="17" height="13" rx="3" /><path d="M20.5 10h-4a2 2 0 0 0 0 4h4" /></Svg>;
export const IconSliders = (p) => <Svg {...p}><path d="M4 8h16M4 16h16" /><circle cx="9" cy="8" r="2.2" fill="currentColor" /><circle cx="15" cy="16" r="2.2" fill="currentColor" /></Svg>;
export const IconBack = (p) => <Svg {...p}><path d="M15 5 8 12l7 7" /></Svg>;
export const IconGear = (p) => <Svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></Svg>;
export const IconEye = (p) => <Svg {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></Svg>;
export const IconEyeOff = (p) => <Svg {...p}><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.6 6.6C3.9 8.4 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 5.4-1.8" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" /></Svg>;
export const IconBell = (p) => <Svg {...p}><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></Svg>;
export const IconUsers = (p) => <Svg {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5" /><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.8c2 .7 3.2 2.5 3.5 5.2" /></Svg>;
export const IconUserPlus = (p) => <Svg {...p}><circle cx="10" cy="8" r="3.5" /><path d="M3 20c.6-3.5 3.5-5.5 7-5.5s6.4 2 7 5.5M19 8v6M16 11h6" /></Svg>;
export const IconInbox = (p) => <Svg {...p}><path d="M4 13.5 6.5 5h11l2.5 8.5V19H4z" /><path d="M4 13.5h5l1 2h4l1-2h5" /></Svg>;
export const IconList = (p) => <Svg {...p}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></Svg>;
export const IconShield = (p) => <Svg {...p}><path d="M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6z" /><path d="m9 12 2 2 4-4" /></Svg>;
export const IconSearch = (p) => <Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></Svg>;
export const IconCheck = (p) => <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
export const IconX = (p) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>;
export const IconMenu = (p) => <Svg {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>;
export const IconChart = (p) => <Svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></Svg>;
export const IconLock = (p) => <Svg {...p}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></Svg>;
export const IconHeart = (p) => <Svg {...p}><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" /></Svg>;
export const IconRefresh = (p) => <Svg {...p}><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" /></Svg>;

export function Smiley({ size = 64 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#7DBFEA" />
      <circle cx="23" cy="28" r="3.4" fill="#4A3426" /><circle cx="41" cy="28" r="3.4" fill="#4A3426" />
      <path d="M22 38q10 9 20 0" stroke="#4A3426" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function PiggyBank({ size = 140 }) {
  return (
    <svg width={size} height={size * 0.9} viewBox="0 0 160 144" aria-hidden="true">
      <ellipse cx="78" cy="132" rx="46" ry="6" fill="#EDE3CF" />
      <circle cx="82" cy="14" r="12" fill="#F2C94C" stroke="#D9A929" strokeWidth="3" />
      <text x="82" y="19.5" textAnchor="middle" fontSize="14" fontWeight="700" fill="#8A6414">฿</text>
      <path d="M44 120v6a8 8 0 0 0 16 0v-4M92 122v4a8 8 0 0 0 16 0v-8" fill="#F7D774" stroke="#D9A929" strokeWidth="3" />
      <path d="M34 74c-10 0-12-12-4-14" fill="none" stroke="#D9A929" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="78" cy="82" rx="48" ry="40" fill="#F7D774" stroke="#D9A929" strokeWidth="3" />
      <path d="M56 46 46 32l26 8" fill="#F7D774" stroke="#D9A929" strokeWidth="3" strokeLinejoin="round" />
      <rect x="66" y="44" width="28" height="7" rx="3.5" fill="#E6B93B" />
      <circle cx="104" cy="70" r="4.5" fill="#4A3426" />
      <circle cx="96" cy="90" r="6" fill="#F4A9A0" opacity=".75" />
      <ellipse cx="124" cy="82" rx="14" ry="11" fill="#F7D774" stroke="#D9A929" strokeWidth="3" />
      <circle cx="120" cy="82" r="2.2" fill="#8A6414" /><circle cx="128" cy="82" r="2.2" fill="#8A6414" />
    </svg>
  );
}

export function Cloud({ className }) {
  return (
    <svg className={className} viewBox="0 0 200 90" aria-hidden="true">
      <path d="M40 80a28 28 0 0 1 4-55.7A36 36 0 0 1 112 18a30 30 0 0 1 48 20 22 22 0 0 1 6 42z" fill="#fff" opacity=".85" />
    </svg>
  );
}
