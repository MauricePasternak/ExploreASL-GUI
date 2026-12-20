import { Alert, List, Text } from "@mantine/core";
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconInfoCircle,
  IconCircleMinus,
} from "@tabler/icons-react";
import type { AlertState, PreflightResult } from "./ProcessingStatusAlert.helpers";

export default function ProcessingStatusAlert({ result }: { result: PreflightResult | null }) {
  if (!result) return null;
  const { state } = result;
  const color =
    state === "error"
      ? "red"
      : state === "warning"
        ? "yellow"
        : state === "ready"
          ? "blue"
          : "gray";
  return (
    <Alert
      color={color}
      icon={renderIcon(state)}
      title={state === "error" ? "Resolve before starting" : undefined}
      variant="light"
      data-testid="processing-status-alert"
      data-state={state}
    >
      {state === "idle" && <Text size="sm">Choose what you want to process.</Text>}
      {state === "error" && renderMessageList(result.errors)}
      {state === "warning" && renderMessageList(result.warnings)}
      {state === "ready" && <Text size="xs">Selection checks passed.</Text>}
    </Alert>
  );
}

function renderIcon(state: AlertState) {
  switch (state) {
    case "idle":
      return <IconCircleMinus size={16} />;
    case "error":
      return <IconAlertTriangle size={16} />;
    case "warning":
      return <IconInfoCircle size={16} />;
    case "ready":
      return <IconCircleCheck size={16} />;
  }
}

function renderMessageList(messages: string[]) {
  if (messages.length === 1) {
    return (
      <Text size="sm" data-testid="processing-status-item">
        {messages[0]}
      </Text>
    );
  }
  return (
    <List size="sm" spacing={4}>
      {messages.map((msg) => (
        <List.Item key={msg} data-testid="processing-status-item">
          {msg}
        </List.Item>
      ))}
    </List>
  );
}
