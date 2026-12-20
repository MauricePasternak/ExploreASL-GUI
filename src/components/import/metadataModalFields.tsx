import { comboboxTestIds } from "../common/comboboxTestIds";
import { numberInputTestIds } from "../common/numberInputTestIds";
import {
  Card,
  Checkbox,
  Group,
  NumberInput,
  Select,
  Stack,
  Text,
  TextInput,
  type ComboboxItem,
} from "@mantine/core";
import { Controller, type Control, type FieldPath } from "react-hook-form";
import { FieldInfoIcon } from "../common/FieldInfoIcon";

import { CommaArrayInput, CommaNumberInput } from "../CommaNumberInput";
import { BIDS_FIELD_DESCRIPTIONS } from "./metadataFieldDescriptions";
import { BIDS_FIELD_HINTS } from "./metadataFieldHints";
import type { MetadataGroupFormValues } from "./metadataModalTypes";

export function MetadataHintLegend() {
  return (
    <Stack gap={4} data-testid="metadata-hint-legend">
      <Text size="sm" c="gray.7" fw={500}>
        Required fields for ExploreASL have a red asterisk (
        <Text span c="#fa5252" fw={700}>
          *
        </Text>
        ) beside the field label.
      </Text>
    </Stack>
  );
}

type BidsFieldName = FieldPath<MetadataGroupFormValues>;

interface BidsFieldLabelProps {
  label: string;
  fieldName: string;
}

export function BidsFieldLabel({ label, fieldName }: BidsFieldLabelProps) {
  const key = (
    fieldName.startsWith("bidsParams.") ? fieldName.slice("bidsParams.".length) : fieldName
  ) as keyof typeof BIDS_FIELD_DESCRIPTIONS;

  const description = BIDS_FIELD_DESCRIPTIONS[key];
  const isRequired = BIDS_FIELD_HINTS[key] === "important";

  if (!description) {
    return (
      <Text size="sm" fw={500} span>
        {label}
        {isRequired && (
          <Text span c="#fa5252" fw={700} style={{ marginLeft: "4px" }}>
            *
          </Text>
        )}
      </Text>
    );
  }

  return (
    <Group gap={6} align="center" style={{ display: "inline-flex", verticalAlign: "middle" }}>
      <Text size="sm" fw={500} span>
        {label}
        {isRequired && (
          <Text span c="#fa5252" fw={700} style={{ marginLeft: "4px" }}>
            *
          </Text>
        )}
      </Text>
      <FieldInfoIcon
        tooltipLabel={description}
        aria-label={`Info for ${label}`}
        data-testid={`metadata-${fieldName}-info`}
      />
    </Group>
  );
}

interface MetadataSectionCardProps {
  title: string;
  testId: string;
  children: React.ReactNode;
}

export function MetadataSectionCard({ title, testId, children }: MetadataSectionCardProps) {
  return (
    <Card withBorder p="md" data-testid={testId} style={{ overflow: "visible" }}>
      <Stack gap="sm">
        <Text fw={600} size="sm">
          {title}
        </Text>
        {children}
      </Stack>
    </Card>
  );
}

interface BidsSelectFieldProps {
  control: Control<MetadataGroupFormValues>;
  name: BidsFieldName;
  label: string;
  data: ComboboxItem[] | string[];
  testId?: string;
}

export function BidsSelectField({ control, name, label, data, testId }: BidsSelectFieldProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Select
          label={<BidsFieldLabel label={label} fieldName={name} />}
          data={data}
          value={(field.value as string | undefined) ?? null}
          onChange={field.onChange}
          clearable
          error={fieldState.error?.message}
          comboboxProps={{ withinPortal: false }}
          {...comboboxTestIds(testId ?? `metadata-${name}`)}
        />
      )}
    />
  );
}

export function BidsBooleanSelectField({
  control,
  name,
  label,
  testId,
}: Omit<BidsSelectFieldProps, "data">) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Select
          label={<BidsFieldLabel label={label} fieldName={name} />}
          data={[
            { value: "true", label: "Yes" },
            { value: "false", label: "No" },
          ]}
          value={typeof field.value === "boolean" ? String(field.value) : null}
          onChange={(value) => field.onChange(value === null ? undefined : value === "true")}
          clearable
          error={fieldState.error?.message}
          comboboxProps={{ withinPortal: false }}
          {...comboboxTestIds(testId ?? `metadata-${name}`)}
        />
      )}
    />
  );
}

interface BidsNumberFieldProps {
  control: Control<MetadataGroupFormValues>;
  name: BidsFieldName;
  label: string;
  decimalScale?: number;
  min?: number;
  testId?: string;
}

export function BidsNumberField({
  control,
  name,
  label,
  decimalScale,
  min,
  testId,
}: BidsNumberFieldProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <NumberInput
          label={<BidsFieldLabel label={label} fieldName={name} />}
          value={
            typeof field.value === "number" || typeof field.value === "string" ? field.value : ""
          }
          onChange={(value) => {
            const number = Number(value);
            field.onChange(value === "" ? undefined : Number.isFinite(number) ? number : value);
          }}
          onBlurCapture={(event) => {
            // NumericFormat clears incomplete drafts on blur; keep them for schema rejection.
            if (typeof field.value === "string") {
              event.stopPropagation();
              field.onBlur();
            }
          }}
          onBlur={field.onBlur}
          decimalScale={decimalScale}
          min={min}
          error={fieldState.error?.message}
          {...numberInputTestIds(testId ?? `metadata-${name}`)}
        />
      )}
    />
  );
}

interface BidsCheckboxFieldProps {
  control: Control<MetadataGroupFormValues>;
  name: BidsFieldName;
  label: string;
  testId?: string;
}

export function BidsCheckboxField({ control, name, label, testId }: BidsCheckboxFieldProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Checkbox
          label={<BidsFieldLabel label={label} fieldName={name} />}
          checked={(field.value as boolean | undefined) ?? false}
          onChange={(event) => field.onChange(event.currentTarget.checked)}
          data-testid={testId ?? `metadata-${name}`}
        />
      )}
    />
  );
}

interface BidsTextFieldProps {
  control: Control<MetadataGroupFormValues>;
  name: BidsFieldName;
  label: string;
  placeholder?: string;
  testId?: string;
}

export function BidsTextField({ control, name, label, placeholder, testId }: BidsTextFieldProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextInput
          label={<BidsFieldLabel label={label} fieldName={name} />}
          placeholder={placeholder}
          value={(field.value as string | undefined) ?? ""}
          onChange={field.onChange}
          error={fieldState.error?.message}
          data-testid={testId ?? `metadata-${name}`}
        />
      )}
    />
  );
}

interface BidsCommaNumberFieldProps {
  control: Control<MetadataGroupFormValues>;
  name: BidsFieldName;
  label: string;
  description?: string;
  testId?: string;
}

/** Number or comma-separated number array (BIDS fields like PostLabelingDelay). */
export function BidsCommaNumberField({
  control,
  name,
  label,
  description,
  testId,
}: BidsCommaNumberFieldProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <CommaNumberInput
          label={<BidsFieldLabel label={label} fieldName={name} />}
          description={description ?? "Comma-separated for multiple values"}
          value={field.value as number | number[] | undefined}
          onChange={field.onChange}
          error={fieldState.error?.message}
          testId={testId ?? `metadata-${name}`}
        />
      )}
    />
  );
}

interface BidsCommaArrayFieldProps {
  control: Control<MetadataGroupFormValues>;
  name: BidsFieldName;
  label: string;
  description?: string;
  testId?: string;
}

/** Comma-separated numeric array only. */
export function BidsCommaArrayField({
  control,
  name,
  label,
  description,
  testId,
}: BidsCommaArrayFieldProps) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <CommaArrayInput
          label={<BidsFieldLabel label={label} fieldName={name} />}
          description={description ?? "Comma-separated numbers"}
          value={field.value as number[] | undefined}
          onChange={field.onChange}
          error={fieldState.error?.message}
          testId={testId ?? `metadata-${name}`}
        />
      )}
    />
  );
}
