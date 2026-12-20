import { comboboxTestIds } from "../common/comboboxTestIds";
import {
  Button,
  Divider,
  Group,
  Modal,
  Select,
  Stack,
  Switch,
  Tabs,
  Text,
  TextInput,
} from "@mantine/core";
import { useState, type ReactNode } from "react";
import { IconTrash } from "@tabler/icons-react";

import { useGlobalStore } from "../../stores/globalStore";
import { logAction } from "../../lib/debug";
import ProfileManager from "./ProfileManager";

interface SettingsModalProps {
  opened: boolean;
  onClose: () => void;
  initialTab?: "general" | "profiles";
  updateCheckControls?: ReactNode;
}

export default function SettingsModal({
  opened,
  onClose,
  initialTab = "general",
  updateCheckControls,
}: SettingsModalProps) {
  const settings = useGlobalStore((state) => state.settings);
  const setTheme = useGlobalStore((state) => state.setTheme);
  const setCheckForUpdatesAutomatically = useGlobalStore(
    (state) => state.setCheckForUpdatesAutomatically,
  );
  const setTokenSubDelimiters = useGlobalStore((state) => state.setTokenSubDelimiters);
  const setPreserveStagingDir = useGlobalStore((state) => state.setPreserveStagingDir);
  const saveSettings = useGlobalStore((state) => state.saveSettings);
  const [newDelimiter, setNewDelimiter] = useState("");

  async function handleClose() {
    logAction("settings_close");
    await saveSettings();
    onClose();
  }

  function addDelimiter() {
    const trimmedDelimiter = newDelimiter.trim();
    if (trimmedDelimiter.length !== 1 || settings.tokenSubDelimiters.includes(trimmedDelimiter)) {
      return;
    }

    setTokenSubDelimiters([...settings.tokenSubDelimiters, trimmedDelimiter]);
    setNewDelimiter("");
  }

  function removeDelimiter(delimiter: string) {
    if (delimiter === "_") {
      return;
    }

    setTokenSubDelimiters(settings.tokenSubDelimiters.filter((value) => value !== delimiter));
  }

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title="Settings"
      size="lg"
      styles={{
        content: { display: "flex", flexDirection: "column", height: "32rem", overflow: "hidden" },
        header: { flexShrink: 0 },
        body: { display: "flex", flex: 1, minHeight: 0 },
      }}
      data-testid="settings-modal"
      attributes={{ close: { "data-testid": "settings-modal-close" } }}
    >
      <Tabs
        defaultValue={initialTab}
        styles={{
          root: { display: "flex", flexDirection: "column", flex: 1, minWidth: 0 },
          list: { flexShrink: 0 },
          panel: { flex: 1, minHeight: 0, overflowY: "auto", paddingInline: 4 },
        }}
        data-testid="settings-tabs"
      >
        <Tabs.List aria-label="Settings sections" data-testid="settings-tab-list">
          <Tabs.Tab value="general" data-testid="settings-tab-general">
            General
          </Tabs.Tab>
          <Tabs.Tab value="profiles" data-testid="settings-tab-profiles">
            Execution Profiles
          </Tabs.Tab>
          <Tabs.Tab value="import" data-testid="settings-tab-import">
            Import
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="general" py="md" tabIndex={0} data-testid="settings-panel-general">
          <Stack gap="md" data-testid="settings-general">
            <Select
              label="Theme"
              data={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
              value={settings.theme}
              onChange={(value) => {
                if (value === "light" || value === "dark") {
                  setTheme(value);
                }
              }}
              {...comboboxTestIds("settings-theme-select")}
            />
            <Divider />
            <Stack gap="xs" align="flex-start" data-testid="settings-updates">
              <Text fw={600}>Updates</Text>
              <Text size="sm" data-testid="settings-gui-version">
                Installed version: ExploreASL GUI {import.meta.env.VITE_APP_VERSION}
              </Text>
              <Switch
                label="Check for updates automatically"
                description="Check when ExploreASL GUI starts. Changes apply on next launch."
                checked={settings.checkForUpdatesAutomatically}
                onChange={(event) => setCheckForUpdatesAutomatically(event.currentTarget.checked)}
                data-testid="settings-auto-update-check"
              />
              {updateCheckControls}
            </Stack>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="profiles" py="md" tabIndex={0} data-testid="settings-panel-profiles">
          <ProfileManager />
        </Tabs.Panel>

        <Tabs.Panel value="import" py="md" tabIndex={0} data-testid="settings-panel-import">
          <Switch
            label="Preserve staging directory"
            description="Keep .easl_staging after a successful import and copy configs to derivatives/ExploreASL_GUI/."
            checked={settings.import.preserveStagingDir}
            onChange={(event) => setPreserveStagingDir(event.currentTarget.checked)}
            data-testid="settings-preserve-staging-dir"
          />

          <Text size="sm" fw={500} mt="md" mb="xs">
            Tokenizer Delimiters
          </Text>
          <Text size="sm" c="dimmed" mb="xs">
            Controls which characters split folder names into sub-blocks during token assignment.
          </Text>

          <Group gap="xs">
            {settings.tokenSubDelimiters.map((delimiter) => (
              <Button
                key={delimiter}
                size="xs"
                variant={delimiter === "_" ? "light" : "default"}
                disabled={delimiter === "_"}
                leftSection={delimiter === "_" ? undefined : <IconTrash size={14} />}
                onClick={() => removeDelimiter(delimiter)}
                data-testid={`settings-delimiter-btn-${delimiter}`}
                aria-label={
                  delimiter === "_"
                    ? `Default delimiter ${delimiter}`
                    : `Remove delimiter ${delimiter}`
                }
              >
                {delimiter}
              </Button>
            ))}
          </Group>

          <Group mt="sm" align="flex-end">
            <TextInput
              label="Add Delimiter"
              placeholder="-"
              value={newDelimiter}
              onChange={(event) => setNewDelimiter(event.currentTarget.value)}
              data-testid="settings-add-delimiter-input"
            />
            <Button onClick={addDelimiter} data-testid="settings-add-delimiter-btn">
              Add Delimiter
            </Button>
          </Group>
        </Tabs.Panel>

        <Divider />
        <Group justify="flex-end" pt="sm" style={{ flexShrink: 0 }} data-testid="settings-footer">
          <Button onClick={handleClose} data-testid="settings-save-close-btn">
            Save & Close
          </Button>
        </Group>
      </Tabs>
    </Modal>
  );
}
