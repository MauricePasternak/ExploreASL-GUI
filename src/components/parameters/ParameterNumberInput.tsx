import { NumberInput, type NumberInputProps } from "@mantine/core";
import { useState } from "react";
import { FIELD_METADATA } from "../../lib/dataParFieldMetadata";
import { useProjectStore } from "../../stores/projectStore";
import { numberInputTestIds } from "../common/numberInputTestIds";
import { DataParFieldLabel } from "./DataParFieldLabel";

type Props = NumberInputProps &
  ({ field: string; testId?: string } | { field?: never; testId: string });

export function ParameterNumberInput({ field, testId, value = "", onChange, ...props }: Props) {
  const error = useProjectStore((state) => field && state.draftErrors[`dataPar.${field}`]);
  // Native acceptance of 0 must not interrupt typing, e.g. 0.05 after 0.0.
  const [formatted, setFormatted] = useState("");
  const display = formatted && Number(formatted) === value ? formatted : value;

  return (
    <NumberInput
      label={field && <DataParFieldLabel fieldKey={field} />}
      placeholder={field && FIELD_METADATA[field].defaultHint}
      error={error}
      clampBehavior="none"
      trimLeadingZeroesOnBlur={false}
      {...props}
      value={display}
      onChange={(next) => {
        setFormatted(typeof next === "string" ? next : "");
        onChange?.(next);
      }}
      onBlurCapture={(event) => {
        // Only intercept a lone sign/point: NumericFormat would clear it. Valid values must release focus.
        if (typeof display === "string" && display && !/\d/.test(display)) event.stopPropagation();
      }}
      onBlur={() => setFormatted("")}
      {...numberInputTestIds(testId ?? `field-${field}`)}
    />
  );
}
