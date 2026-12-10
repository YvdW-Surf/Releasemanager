import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type {
  ClientConfig,
  IsoDate,
  ReleaseDetail,
  ReleaseEnvironment,
} from "@releasecalendar/shared";
import { useState } from "react";
import { useEnvironmentMutations } from "../api/releases.ts";
import { classNames } from "../lib/class-names.ts";
import { environmentDisplay } from "../lib/format.ts";
import styles from "./EnvironmentChecklist.module.css";
import { EnvironmentLabel } from "./ReleaseIndicators.tsx";
import { ConfirmButton, errorText } from "./States.tsx";
import { useToast } from "./Toasts.tsx";
import ui from "./ui.module.css";

// The planned-dates checklist (spec, "Planned Dates per Environment"). Every change saves
// itself: optimistic update, rolled back with a retry toast when the API refuses it.

interface EnvironmentChecklistProps {
  readonly release: ReleaseDetail;
  readonly config: ClientConfig;
}

export function EnvironmentChecklist({
  release,
  config,
}: EnvironmentChecklistProps) {
  const toast = useToast();
  const { update, reorder, remove, add } = useEnvironmentMutations(release.id);
  const rows = release.environments;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const label = (row: ReleaseEnvironment): string =>
    environmentDisplay(row.environment, config).label;

  const saveRow = (
    row: ReleaseEnvironment,
    change: { installed?: boolean; plannedDate?: IsoDate | null },
  ): void => {
    const attempt = (): void => {
      update.mutate(
        { rowId: row.id, change },
        {
          onError: (error) => {
            toast({
              message: `${label(row)} was not saved: ${errorText(error)}`,
              retry: attempt,
            });
          },
        },
      );
    };
    attempt();
  };

  const saveOrder = (rowIds: number[]): void => {
    const attempt = (): void => {
      reorder.mutate(rowIds, {
        onError: (error) => {
          toast({
            message: `The new order was not saved: ${errorText(error)}`,
            retry: attempt,
          });
        },
      });
    };
    attempt();
  };

  const removeRow = (row: ReleaseEnvironment): void => {
    const attempt = (): void => {
      remove.mutate(row.id, {
        onError: (error) => {
          toast({
            message: `${label(row)} was not removed: ${errorText(error)}`,
            retry: attempt,
          });
        },
      });
    };
    attempt();
  };

  const onDragEnd = ({ active, over }: DragEndEvent): void => {
    if (over === null || active.id === over.id) {
      return;
    }
    const from = rows.findIndex((row) => row.id === active.id);
    const to = rows.findIndex((row) => row.id === over.id);
    if (from === -1 || to === -1) {
      return;
    }
    saveOrder(arrayMove([...rows], from, to).map((row) => row.id));
  };

  // Screen-reader texts for keyboard reordering (spec: drag-and-drop alternatives).
  const rowLabel = (id: UniqueIdentifier): string => {
    const row = rows.find((candidate) => candidate.id === id);
    return row === undefined ? "Environment" : label(row);
  };
  const position = (id: UniqueIdentifier): string =>
    `position ${String(rows.findIndex((row) => row.id === id) + 1)} of ${String(rows.length)}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${rowLabel(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over === null
        ? `${rowLabel(active.id)} is not over a position.`
        : `${rowLabel(active.id)} is over ${position(over.id)}.`,
    onDragEnd: ({ active, over }) =>
      over === null
        ? `${rowLabel(active.id)} was dropped back in place.`
        : `${rowLabel(active.id)} was dropped at ${position(over.id)}.`,
    onDragCancel: ({ active }) =>
      `Moving ${rowLabel(active.id)} was cancelled.`,
  };
  const accessibility = {
    announcements,
    screenReaderInstructions: {
      draggable:
        "To reorder, press space or enter on the move button, use the arrow keys to move the environment, and press space or enter again to drop it. Press escape to cancel.",
    },
  };

  return (
    <div>
      {rows.length === 0 ? (
        <p className={ui.muted}>
          No environments. Progress shows “n/a” until you add one.
        </p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={accessibility}
        >
          <SortableContext
            items={rows.map((row) => row.id)}
            strategy={verticalListSortingStrategy}
          >
            <ul className={styles.list} aria-label="Environments">
              {rows.map((row) => (
                <ChecklistRow
                  key={row.id}
                  row={row}
                  config={config}
                  onInstalled={(installed) => {
                    saveRow(row, { installed });
                  }}
                  onDate={(plannedDate) => {
                    saveRow(row, { plannedDate });
                  }}
                  onRemove={() => {
                    removeRow(row);
                  }}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <AddEnvironment
        rows={rows}
        config={config}
        pending={add.isPending}
        onAdd={(environment) => {
          add.mutate(
            { environment },
            {
              onError: (error) => {
                toast({
                  message: `${environmentDisplay(environment, config).label} was not added: ${errorText(error)}`,
                });
              },
            },
          );
        }}
      />
    </div>
  );
}

interface ChecklistRowProps {
  readonly row: ReleaseEnvironment;
  readonly config: ClientConfig;
  readonly onInstalled: (installed: boolean) => void;
  readonly onDate: (date: IsoDate | null) => void;
  readonly onRemove: () => void;
}

function ChecklistRow({
  row,
  config,
  onInstalled,
  onDate,
  onRemove,
}: ChecklistRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id });
  const name = environmentDisplay(row.environment, config).label;

  return (
    <li
      ref={setNodeRef}
      className={classNames(styles.row, isDragging && styles.dragging)}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={row.installed}
          onChange={(event) => {
            onInstalled(event.target.checked);
          }}
        />
        <span className="visually-hidden">Installed on {name}</span>
        <EnvironmentLabel environment={row.environment} config={config} />
      </label>
      <DateInput name={name} value={row.plannedDate} onChange={onDate} />
      <span className={styles.rowActions}>
        <button
          type="button"
          ref={setActivatorNodeRef}
          className={styles.handle}
          aria-label={`Move ${name}`}
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>
        <ConfirmButton
          label="×"
          ariaLabel={`Remove ${name}`}
          question={`Remove ${name}?`}
          confirmLabel="Remove"
          onConfirm={onRemove}
        />
      </span>
    </li>
  );
}

/**
 * Saves when the field loses focus (or on Enter). Browsers report a "complete" date after every
 * digit of the year, so saving on each change would store dates such as 0002-12-16.
 */
function DateInput({
  name,
  value,
  onChange,
}: {
  readonly name: string;
  readonly value: IsoDate | null;
  readonly onChange: (date: IsoDate | null) => void;
}) {
  const [typed, setTyped] = useState<string | undefined>(undefined);

  const commit = (): void => {
    if (
      typed !== undefined &&
      typed !== (value ?? "") &&
      (typed === "" || isPlausibleDate(typed))
    ) {
      onChange(typed === "" ? null : typed);
    }
    setTyped(undefined);
  };

  return (
    <input
      type="date"
      aria-label={`Planned date for ${name}`}
      value={typed ?? value ?? ""}
      onChange={(event) => {
        setTyped(event.target.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
      }}
    />
  );
}

/** `YYYY-MM-DD` with a year from 2000: guards against a half-typed year. */
export function isPlausibleDate(value: string): boolean {
  return /^(2\d{3})-\d{2}-\d{2}$/.test(value);
}

interface AddEnvironmentProps {
  readonly rows: readonly ReleaseEnvironment[];
  readonly config: ClientConfig;
  readonly pending: boolean;
  readonly onAdd: (environment: string) => void;
}

/** Configured environments that are not in the list yet. */
function AddEnvironment({ rows, config, pending, onAdd }: AddEnvironmentProps) {
  const available = config.environments.filter(
    (environment) => !rows.some((row) => row.environment === environment.key),
  );
  const [choice, setChoice] = useState("");
  const selected = available.some((environment) => environment.key === choice)
    ? choice
    : (available[0]?.key ?? "");

  if (available.length === 0) {
    return null;
  }
  return (
    <div className={classNames(ui.actions, styles.add)}>
      <label htmlFor="add-environment">Add environment</label>
      <select
        id="add-environment"
        value={selected}
        onChange={(event) => {
          setChoice(event.target.value);
        }}
      >
        {available.map((environment) => (
          <option key={environment.key} value={environment.key}>
            {environment.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending || selected === ""}
        onClick={() => {
          onAdd(selected);
        }}
      >
        {pending ? "Adding…" : "Add"}
      </button>
    </div>
  );
}
