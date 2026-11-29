import type { ManifestUiState } from "../../schemas/project";
import { resolvedVerdict, type ManifestDisagreement } from "../../stores/manifestStore";

export function areDisagreementsResolved(
  disagreements: ManifestDisagreement[],
  resolvedVerdicts: ManifestUiState["resolvedVerdicts"] | undefined,
  resolvedRunVerdicts?: ManifestUiState["resolvedRunVerdicts"],
) {
  return disagreements.every((disagreement) =>
    Boolean(
      resolvedVerdict(
        { resolvedVerdicts: resolvedVerdicts ?? {}, resolvedRunVerdicts },
        disagreement,
      ),
    ),
  );
}
