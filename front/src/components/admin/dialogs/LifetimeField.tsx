"use client";

import { LIFETIME_PRESETS, LIFETIME_UNIT } from "@components/admin/config/demoAccounts";
import { fromHours, presetOf, toHours } from "@components/admin/helpers/demoAccountDisplay";
import { FilterChip } from "@components/shared/FilterChip";
import { TextInput } from "@components/shared/TextInput";
import useTranslations from "@i18n/useTranslations";
import { fieldErrorId, fieldLabelId } from "@lib/fieldIds";
import { useState } from "react";

import type { LifetimePreset, LifetimeUnit } from "@components/admin/interfaces/demoAccountTypes";

interface LifetimeFieldProps {
  id: string;
  hours: number;
  onChange: (hours: number) => void;
  error?: string;
}

const PRESETS = Object.keys(LIFETIME_PRESETS) as LifetimePreset[];
const UNITS = Object.values(LIFETIME_UNIT);

/**
 * A demo account's lifetime (PFA-337): quick choices — 24 h, 7 days, 30 days, 6 months — or a
 * custom number of hours or days. Always held in hours.
 */
const LifetimeField = ({ id, hours, onChange, error }: LifetimeFieldProps) => {
  const text = useTranslations("admin");
  const [custom, setCustom] = useState(presetOf(hours) === null);
  const [unit, setUnit] = useState<LifetimeUnit>(fromHours(hours).unit);
  const [draft, setDraft] = useState(String(fromHours(hours).value));

  const pickPreset = (preset: LifetimePreset) => {
    setCustom(false);
    onChange(LIFETIME_PRESETS[preset]);
  };

  const openCustom = () => {
    setCustom(true);
    const current = fromHours(hours);
    setUnit(current.unit);
    setDraft(String(current.value));
  };

  const changeCustom = (value: string, nextUnit: LifetimeUnit) => {
    setDraft(value);
    setUnit(nextUnit);
    onChange(toHours({ value: value.trim() === "" ? Number.NaN : Number(value), unit: nextUnit }));
  };

  return (
    <div className="flex flex-col gap-2.5">
      <fieldset
        aria-labelledby={fieldLabelId(id)}
        className="flex flex-wrap gap-1.5"
      >
        {PRESETS.map((preset) => (
          <FilterChip
            key={preset}
            active={!custom && hours === LIFETIME_PRESETS[preset]}
            aria-pressed={!custom && hours === LIFETIME_PRESETS[preset]}
            onClick={() => pickPreset(preset)}
            className="num rounded-md px-3"
          >
            {text.form.presets[preset]}
          </FilterChip>
        ))}
        <FilterChip
          active={custom}
          aria-pressed={custom}
          onClick={openCustom}
          className="rounded-md px-3"
        >
          {text.form.custom}
        </FilterChip>
      </fieldset>

      {custom && (
        <div className="flex items-center gap-2">
          <TextInput
            id={id}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={draft}
            aria-label={text.form.customValue}
            aria-describedby={error ? fieldErrorId(id) : undefined}
            onChange={(event) => changeCustom(event.target.value, unit)}
            className="num w-28"
          />
          <fieldset
            aria-label={text.form.customValue}
            className="flex gap-1.5"
          >
            {UNITS.map((option) => (
              <FilterChip
                key={option}
                active={unit === option}
                aria-pressed={unit === option}
                onClick={() => changeCustom(draft, option)}
                className="rounded-md px-3"
              >
                {text.form.units[option]}
              </FilterChip>
            ))}
          </fieldset>
        </div>
      )}

      {error ? (
        <p
          id={fieldErrorId(id)}
          className="text-xs text-neg"
        >
          {error}
        </p>
      ) : (
        <p className="text-xs text-ink-4">{text.form.lifetimeHelp}</p>
      )}
    </div>
  );
};

export default LifetimeField;
