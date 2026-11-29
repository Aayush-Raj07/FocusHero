import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function PlusIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" {...props}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="2.6" />
      <path d="M8.6 2.6h2.8l.5 1.9 1.6.9 1.9-.6 1.4 2.4-1.4 1.4v1.8l1.4 1.4-1.4 2.4-1.9-.6-1.6.9-.5 1.9H8.6l-.5-1.9-1.6-.9-1.9.6-1.4-2.4L4.6 11V9.2L3.2 7.8l1.4-2.4 1.9.6 1.6-.9.5-1.9Z" />
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 10 12" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M1 1.3a.6.6 0 0 1 .9-.5l7 4.2a.6.6 0 0 1 0 1l-7 4.2a.6.6 0 0 1-.9-.5V1.3Z" />
    </svg>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" {...props}>
      <rect x="1.5" y="1" width="3" height="10" rx="1" />
      <rect x="7.5" y="1" width="3" height="10" rx="1" />
    </svg>
  );
}

export function StopIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true" {...props}>
      <rect x="1.5" y="1.5" width="9" height="9" rx="1.5" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" {...props}>
      <path d="M3 3l8 8M11 3l-8 8" />
    </svg>
  );
}

export function GripIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 10 16" fill="currentColor" aria-hidden="true" {...props}>
      <circle cx="3" cy="5" r="1.1" />
      <circle cx="7" cy="5" r="1.1" />
      <circle cx="3" cy="8" r="1.1" />
      <circle cx="7" cy="8" r="1.1" />
      <circle cx="3" cy="11" r="1.1" />
      <circle cx="7" cy="11" r="1.1" />
    </svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M8 2.5v7M5.2 6.8 8 9.6l2.8-2.8M2.8 12.5h10.4" />
    </svg>
  );
}

export function UploadIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M8 13.5v-7M5.2 9.2 8 6.4l2.8 2.8M2.8 3.5h10.4" />
    </svg>
  );
}

export function ReviewIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <rect x="2.6" y="3.6" width="14.8" height="14" rx="2.4" />
      <path d="M6.2 2v3.1M13.8 2v3.1M2.6 8h14.8M6.4 12.4l1.8 1.8 3.6-3.8" />
    </svg>
  );
}

export function FlameIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 12 14" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M6.2.4c.3 2.2-1.7 3-1.7 5.1 0 .9.5 1.6.9 1.9.3-.9 1-1.5 1.7-2 .2 1.2 1.9 2.1 1.9 4.1 0 2-1.6 3.7-3.8 3.7S.9 11.5.9 9.4C.9 5.7 4.5 4 6.2.4Z" />
    </svg>
  );
}
