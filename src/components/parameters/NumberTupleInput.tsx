import { Group } from "@mantine/core";
import { ParameterNumberInput } from "./ParameterNumberInput";

type TupleDraft = [number | string, number | string, number | string];

export interface NumberTupleInputProps {
  value: TupleDraft | undefined;
  onChange: (v: TupleDraft) => void;
  /** Axis labels; defaults to ["X", "Y", "Z"]. Also used for testid suffixes. */
  labels?: [string, string, string];
  testId?: string;
  min?: number;
  /** Restrict input to integers (strips decimals on change). */
  integerOnly?: boolean;
  suffix?: string;
  placeholder?: [number, number, number];
}

const DEFAULT_LABELS: [string, string, string] = ["X", "Y", "Z"];

export function NumberTupleInput({
  value,
  onChange,
  labels = DEFAULT_LABELS,
  testId = "number-tuple",
  min = 0,
  integerOnly = false,
  suffix,
  placeholder,
}: NumberTupleInputProps) {
  const updateIndex = (index: number, inputValue: number | string) => {
    const next: TupleDraft = value ? [...value] : ["", "", ""];
    next[index] = inputValue;
    onChange(next);
  };

  return (
    <Group gap="xs" align="flex-end">
      {labels.map((label, i) => {
        const testIdSuffix = labels === DEFAULT_LABELS ? label : String(i);
        return (
          <ParameterNumberInput
            key={label}
            label={label}
            value={value?.[i]}
            onChange={(v) => updateIndex(i, v)}
            allowDecimal={!integerOnly}
            size="xs"
            w={80}
            min={min}
            suffix={suffix}
            placeholder={placeholder?.[i]?.toString()}
            testId={`${testId}-${testIdSuffix}`}
          />
        );
      })}
    </Group>
  );
}
