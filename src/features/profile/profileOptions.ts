import {
  getDisciplinesForRole,
  getSpecializationsForDiscipline,
} from '@/src/constants/category';

export type ProfileOption = {
  id: string;
  label: string;
  name?: string;
  roleIds?: string[];
  disciplineIds?: string[];
};

type RawOption = {
  id?: string;
  label?: string;
  name?: string;
  value?: string;
  roleId?: string;
  roleIds?: string[];
  disciplineId?: string;
  disciplineIds?: string[];
};

function toIdList(...values: Array<string | string[] | undefined>): string[] {
  const ids = values.flatMap((value) => {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  });
  return [...new Set(ids.map((id) => String(id).trim()).filter(Boolean))];
}

/** Normalize option IDs for cross-format matching (DESIGNERS ↔ designers, URBAN_PLANNER ↔ urban-planner). */
export function canonicalOptionId(id: string): string {
  return id.trim().toLowerCase().replace(/_/g, '-');
}

export function optionIdsMatch(a: string, b: string): boolean {
  return canonicalOptionId(a) === canonicalOptionId(b);
}

export function formatOptionIdAsLabel(id: string): string {
  return canonicalOptionId(id)
    .split(/[-\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function findOptionById(
  options: ProfileOption[],
  id: string,
): ProfileOption | undefined {
  const needle = canonicalOptionId(id);
  return options.find((option) => canonicalOptionId(option.id) === needle);
}

export function isIdSelected(selectedIds: string[], optionId: string): boolean {
  const needle = canonicalOptionId(optionId);
  return selectedIds.some((id) => canonicalOptionId(id) === needle);
}

export function removeIdByMatch(ids: string[], targetId: string): string[] {
  const needle = canonicalOptionId(targetId);
  return ids.filter((id) => canonicalOptionId(id) !== needle);
}

export function normalizeOptions(items?: RawOption[]): ProfileOption[] {
  if (!items?.length) return [];

  return items
    .map((item): ProfileOption | null => {
      const id = String(item.id ?? item.value ?? item.label ?? item.name ?? '').trim();
      const label = String(item.label ?? item.name ?? item.value ?? id).trim();
      if (!id) return null;

      const roleIds = toIdList(item.roleIds, item.roleId);
      const disciplineIds = toIdList(item.disciplineIds, item.disciplineId);

      return {
        id,
        label,
        ...(item.name ? { name: item.name } : {}),
        ...(roleIds.length ? { roleIds } : {}),
        ...(disciplineIds.length ? { disciplineIds } : {}),
      };
    })
    .filter((item): item is ProfileOption => item !== null);
}

export function resolveOptionLabel(
  options: ProfileOption[],
  value?: string,
): string | undefined {
  if (!value?.trim()) return undefined;

  const match = findOptionById(options, value);
  return match?.label ?? formatOptionIdAsLabel(value);
}

export function resolveOptionLabels(
  options: ProfileOption[],
  ids?: string[],
): string[] {
  if (!ids?.length) return [];
  return ids
    .map((id) => resolveOptionLabel(options, id))
    .filter((label): label is string => Boolean(label));
}

export function toggleId(ids: string[], id: string): string[] {
  return isIdSelected(ids, id)
    ? removeIdByMatch(ids, id)
    : [...ids, id];
}

/** Always true — discipline→specialization is defined in category constants. */
export function specializationsAreDisciplineLinked(_options?: ProfileOption[]): boolean {
  return true;
}

export function filterDisciplinesByRole(
  disciplines: ProfileOption[],
  roleId?: string,
): ProfileOption[] {
  const fromMap = getDisciplinesForRole(roleId);
  if (fromMap.length) {
    return fromMap.map((item) => {
      const apiMatch = findOptionById(disciplines, item.id);
      return {
        id: item.id,
        label: apiMatch?.label ?? item.label,
      };
    });
  }

  if (!roleId?.trim()) return disciplines;
  const role = roleId.trim();
  const roleScoped = disciplines.filter(
    (item) =>
      !item.roleIds?.length ||
      item.roleIds.some((id) => optionIdsMatch(id, role)),
  );
  return roleScoped.length ? roleScoped : disciplines;
}

/**
 * Specializations for a discipline — uses the hardcoded category tree
 * (same as web frontend SUB2_BY_SUB1). Falls back to API-linked options.
 */
export function filterSpecializationsByDiscipline(
  specializations: ProfileOption[],
  disciplineId: string,
  _disciplineLinked = true,
): ProfileOption[] {
  const fromMap = getSpecializationsForDiscipline(disciplineId);
  if (fromMap.length) {
    return fromMap.map((item) => {
      const apiMatch = findOptionById(specializations, item.id);
      return {
        id: item.id,
        label: apiMatch?.label ?? item.label,
      };
    });
  }

  // Discipline has no specialization tier (e.g. Builders → Buildings)
  // or unknown discipline — only use API disciplineIds if present
  const scoped = specializations.filter((item) =>
    item.disciplineIds?.some((id) => optionIdsMatch(id, disciplineId)),
  );
  return scoped;
}

/** Selected specializations that belong to a given discipline. */
export function getSelectedSpecializationsForDiscipline(
  specializations: ProfileOption[],
  disciplineId: string,
  selectedIds: string[] = [],
): ProfileOption[] {
  const scoped = filterSpecializationsByDiscipline(specializations, disciplineId, true);
  return scoped.filter((item) => isIdSelected(selectedIds, item.id));
}

export function getSelectedOptions(
  options: ProfileOption[],
  selectedIds: string[] = [],
): ProfileOption[] {
  return selectedIds.map((id) => {
    const match = findOptionById(options, id);
    if (match) return match;
    return { id, label: formatOptionIdAsLabel(id) };
  });
}

export function pruneSpecializationsForDisciplines(
  specializationIds: string[] = [],
  specializations: ProfileOption[],
  disciplineIds: string[] = [],
  _disciplineLinked = true,
): string[] {
  if (!disciplineIds.length) {
    return specializationIds;
  }

  const allowed = new Set<string>();
  for (const disciplineId of disciplineIds) {
    for (const option of filterSpecializationsByDiscipline(
      specializations,
      disciplineId,
    )) {
      allowed.add(canonicalOptionId(option.id));
    }
  }

  return specializationIds.filter((id) => allowed.has(canonicalOptionId(id)));
}

/**
 * Extract flat string-ID arrays from a profile response.
 * The backend may return `disciplines` as object arrays or `disciplineIds` as
 * string arrays — this handles both.
 */
export function normalizeProfileIds(raw: Record<string, unknown>): {
  disciplineIds: string[];
  specializationIds: string[];
  projectTypeIds: string[];
} {
  const extract = (key: string, altKey: string): string[] => {
    const val = raw[key] ?? raw[altKey];
    if (!Array.isArray(val) || val.length === 0) return [];
    if (typeof val[0] === 'string') return val as string[];
    if (typeof val[0] === 'object' && val[0] !== null) {
      return val
        .map((o: Record<string, unknown>) =>
          String(o.id ?? o._id ?? o.value ?? ''),
        )
        .filter(Boolean);
    }
    return [];
  };

  return {
    disciplineIds: extract('disciplines', 'disciplineIds'),
    specializationIds: extract('specializations', 'specializationIds'),
    projectTypeIds: extract('projectTypes', 'projectTypeIds'),
  };
}

export type CareerSelection = {
  discipline: string;
  specializations: { specialization: string; projectTypes: string[] }[];
};

function readCareerTree(raw: unknown): CareerSelection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => ({
      discipline: String(item.discipline ?? ''),
      specializations: (Array.isArray(item.specializations) ? item.specializations : [])
        .filter((sp): sp is Record<string, unknown> => !!sp && typeof sp === 'object')
        .map((sp) => ({
          specialization: String(sp.specialization ?? ''),
          projectTypes: Array.isArray(sp.projectTypes) ? sp.projectTypes.map(String) : [],
        })),
    }));
}

/**
 * The discipline -> specialization -> project-types tree the backend stores
 * as the source of truth (`categorySelections`; it derives the flat
 * discipline/specialization/projectType lists from it whenever it is
 * non-empty). The app edits the flat lists, so the tree is rebuilt from
 * them here -- sending the old tree back unchanged would make the backend
 * silently ignore every expertise edit made in the app.
 *
 * Each specialization keeps the project types it already had in the saved
 * tree (web keeps them per specialization); project types picked in the app
 * that aren't attached anywhere yet are added to every selected
 * specialization, since the app picks them for the profile as a whole.
 *
 * Returns null when the selection can't be expressed as a tree without
 * losing project types (project types picked but no specialization) --
 * callers then send an empty tree so the backend keeps the flat lists.
 */
export function buildCategorySelections(
  form: ExpertiseForm,
  savedTree: unknown,
  specializations: ProfileOption[],
): CareerSelection[] | null {
  const disciplineIds = form.disciplineIds ?? [];
  // A discipline without a specialization tier is saved as its own
  // specialization (as web does), so drop that stand-in before nesting.
  const tierless = disciplineIds.filter((id) => isTierless(id, specializations));
  const specializationIds = (form.specializationIds ?? []).filter(
    (id) => !tierless.some((d) => optionIdsMatch(d, id)),
  );
  const projectTypeIds = form.projectTypeIds ?? [];

  const savedTypesBySpec = new Map<string, string[]>();
  for (const discipline of readCareerTree(savedTree)) {
    for (const sp of discipline.specializations) {
      const key = canonicalOptionId(sp.specialization);
      savedTypesBySpec.set(key, [...(savedTypesBySpec.get(key) ?? []), ...sp.projectTypes]);
    }
  }

  const assigned = new Set<string>();
  const tree: CareerSelection[] = disciplineIds.map((discipline) => {
    const scoped = filterSpecializationsByDiscipline(specializations, discipline);
    const specs = specializationIds.filter(
      (id) => !assigned.has(canonicalOptionId(id)) && scoped.some((o) => optionIdsMatch(o.id, id)),
    );
    specs.forEach((id) => assigned.add(canonicalOptionId(id)));
    return { discipline, specializations: specs.map((id) => ({ specialization: id, projectTypes: [] })) };
  });

  // Specializations no selected discipline claims stay with the first one
  // rather than being dropped.
  const orphanSpecs = specializationIds.filter((id) => !assigned.has(canonicalOptionId(id)));
  if (orphanSpecs.length && tree.length) {
    tree[0].specializations.push(
      ...orphanSpecs.map((id) => ({ specialization: id, projectTypes: [] as string[] })),
    );
  }

  // Project types picked per specialization are saved exactly as picked.
  if (form.typesBySpec) {
    for (const entry of tree) {
      if (tierless.includes(entry.discipline) && form.typesBySpec[canonicalOptionId(entry.discipline)]?.length) {
        entry.specializations.push({ specialization: entry.discipline, projectTypes: [] });
      }
      for (const sp of entry.specializations) {
        sp.projectTypes = form.typesBySpec[canonicalOptionId(sp.specialization)] ?? [];
      }
    }
    return tree;
  }

  const allSpecs = tree.flatMap((d) => d.specializations);
  const usedTypes = new Set<string>();
  for (const sp of allSpecs) {
    const previous = savedTypesBySpec.get(canonicalOptionId(sp.specialization)) ?? [];
    sp.projectTypes = projectTypeIds.filter((pt) => previous.some((p) => optionIdsMatch(p, pt)));
    sp.projectTypes.forEach((pt) => usedTypes.add(canonicalOptionId(pt)));
  }
  const leftoverTypes = projectTypeIds.filter((pt) => !usedTypes.has(canonicalOptionId(pt)));
  if (leftoverTypes.length) {
    if (!allSpecs.length) return null;
    for (const sp of allSpecs) sp.projectTypes = [...sp.projectTypes, ...leftoverTypes];
  }
  return tree;
}

export type ExpertiseForm = {
  disciplineIds?: string[];
  specializationIds?: string[];
  projectTypeIds?: string[];
  /** Project types per specialization (or per discipline that has none). */
  typesBySpec?: Record<string, string[]>;
};

function isTierless(disciplineId: string, specializations: ProfileOption[]): boolean {
  return (
    specializations.length > 0 &&
    filterSpecializationsByDiscipline(specializations, disciplineId).length === 0
  );
}

/** What project types are picked for: each selected specialization of a
 *  discipline, or the discipline itself when it has no specializations. */
export function projectTypeTargets(
  form: ExpertiseForm,
  disciplineId: string,
  specializations: ProfileOption[],
): string[] {
  if (isTierless(disciplineId, specializations)) return [disciplineId];
  const scoped = filterSpecializationsByDiscipline(specializations, disciplineId);
  return (form.specializationIds ?? []).filter((id) =>
    scoped.some((o) => optionIdsMatch(o.id, id)),
  );
}

export function typesFor(form: ExpertiseForm, target: string): string[] {
  return form.typesBySpec?.[canonicalOptionId(target)] ?? [];
}

/** Keeps the flat `projectTypeIds` equal to everything picked for the
 *  current selection. */
export function syncProjectTypes<T extends ExpertiseForm>(
  form: T,
  specializations: ProfileOption[],
): T {
  const targets = (form.disciplineIds ?? []).flatMap((d) =>
    projectTypeTargets(form, d, specializations),
  );
  return { ...form, projectTypeIds: [...new Set(targets.flatMap((t) => typesFor(form, t)))] };
}

/** Per-specialization project types of a saved profile. Profiles saved
 *  without a tree share their flat list across every selection. */
export function readTypesBySpec(savedTree: unknown, flat: ExpertiseForm): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const saved = readCareerTree(savedTree).flatMap((d) => d.specializations);
  for (const sp of saved) {
    result[canonicalOptionId(sp.specialization)] = sp.projectTypes;
  }
  if (!saved.length) {
    for (const id of [...(flat.disciplineIds ?? []), ...(flat.specializationIds ?? [])]) {
      result[canonicalOptionId(id)] = flat.projectTypeIds ?? [];
    }
  }
  return result;
}
