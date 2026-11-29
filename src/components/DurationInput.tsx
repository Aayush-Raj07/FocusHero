import { useState } from 'react';

interface DurationInputProps {
  hours: number;
  minutes: number;
  onChange: (hours: number, minutes: number) => void;
  disabled?: boolean;
  idPrefix: string;
}

/** Local text state keeps typing comfortable; the parent receives parsed hours/minutes. */
export function DurationInput({ hours, minutes, onChange, disabled, idPrefix }: DurationInputProps) {
  const [hourText, setHourText] = useState(String(hours));
  const [minuteText, setMinuteText] = useState(String(minutes));

  const parsedHours = Math.max(0, Math.min(24, Number(hourText) || 0));
  const parsedMinutes = Math.max(0, Math.min(59, Number(minuteText) || 0));

  return (
    <div className="duration-input">
      <label className="visually-hidden" htmlFor={`${idPrefix}-hours`}>
        Hours
      </label>
      <input
        id={`${idPrefix}-hours`}
        inputMode="numeric"
        min={0}
        max={24}
        type="number"
        value={hourText}
        disabled={disabled}
        onChange={(event) => {
          setHourText(event.target.value);
          onChange(Math.max(0, Math.min(24, Number(event.target.value) || 0)), parsedMinutes);
        }}
      />
      <span>h</span>
      <label className="visually-hidden" htmlFor={`${idPrefix}-minutes`}>
        Minutes
      </label>
      <input
        id={`${idPrefix}-minutes`}
        inputMode="numeric"
        min={0}
        max={59}
        type="number"
        value={minuteText}
        disabled={disabled}
        onChange={(event) => {
          setMinuteText(event.target.value);
          onChange(parsedHours, Math.max(0, Math.min(59, Number(event.target.value) || 0)));
        }}
      />
      <span>m</span>
    </div>
  );
}
