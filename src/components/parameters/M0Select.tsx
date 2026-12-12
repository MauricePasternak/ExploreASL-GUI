import { Select, Stack } from "@mantine/core";
import { comboboxTestIds } from "../common/comboboxTestIds";
import { ParameterNumberInput } from "./ParameterNumberInput";
import { M0_OPTIONS } from "../../lib/dataParFieldMetadata";

interface M0SelectProps {
  value: string | number | undefined;
  onChange: (value: string | number) => void;
  "data-testid"?: string;
}

export function M0Select({
  value,
  onChange,
  "data-testid": dataTestId = "field-M0",
}: M0SelectProps) {
  const selectValue =
    value === undefined ? null : (M0_OPTIONS.find((o) => o.value === value)?.value ?? "__custom__");

  return (
    <Stack gap="xs">
      <Select
        data={M0_OPTIONS}
        value={selectValue}
        onChange={(v) => {
          if (v) onChange(v === "__custom__" ? "" : v);
        }}
        placeholder="Select M0 source"
        {...comboboxTestIds(dataTestId)}
      />
      {selectValue === "__custom__" && (
        <ParameterNumberInput
          field="M0"
          value={value === "__custom__" ? "" : value}
          onChange={onChange}
          placeholder="Custom M0 value"
          label="Custom value"
          testId={`${dataTestId}-custom`}
        />
      )}
    </Stack>
  );
}
