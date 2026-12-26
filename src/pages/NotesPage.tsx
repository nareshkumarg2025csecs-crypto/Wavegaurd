import React, { useMemo, useState } from 'react';
import { Edit2, NotebookPen, Plus, Search, Trash2, X } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useWaveGuard } from '../contexts/WaveGuardContext';
import { cn, formatDateTime } from '../lib/utils';
import type { NoteCategory, NoteItem } from '../types/waveguard';

const CATEGORIES: NoteCategory[] = ['Observation', 'Testing', 'Issue', 'Maintenance'];

const CATEGORY_BADGE: Record<NoteCategory, string> = {
  Observation: 'bg-primary-light text-primary border-primary/20',
  Testing: 'bg-success-light text-success border-success/20',
  Issue: 'bg-danger-light text-danger border-danger/20',
  Maintenance: 'bg-warning-light text-warning border-warning/25',
};

export const NotesPage: React.FC = () => {
  const { notes, latest, addNote, editNote, removeNote, searchQuery } = useWaveGuard();
  const [categoryFilter, setCategoryFilter] = useState<'All' | NoteCategory>('All');
  const [localSearch, setLocalSearch] = useState('');

  // Modal / Form state
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NoteCategory>('Observation');
  const [includeSnapshot, setIncludeSnapshot] = useState(true);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditingNote(null);
    setTitle('');
    setBody('');
    setCategory('Observation');
    setIncludeSnapshot(true);
    setShowModal(true);
  };

  const openEdit = (note: NoteItem) => {
    setEditingNote(note);
    setTitle(note.title);
    setBody(note.body);
    setCategory(note.category);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSaving(true);
    try {
      if (editingNote) {
        await editNote(editingNote.id, {
          title: title.trim(),
          body: body.trim(),
          category,
        });
      } else {
        await addNote({
          title: title.trim(),
          body: body.trim(),
          category,
          includeSnapshot,
        });
      }
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const filteredNotes = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return notes.filter((n) => {
      if (categoryFilter !== 'All' && n.category !== categoryFilter) return false;
      if (q) {
        const match =
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          n.category.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [notes, categoryFilter, localSearch, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-heading tracking-tight">
            Experiment Notes
          </h1>
          <p className="text-sm text-body mt-1">
            Document tank tests, calibration runs, issues, and maintenance with optional sensor
            snapshots.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover transition-colors shadow-sm self-start"
        >
          <Plus size={17} strokeWidth={1.8} />
          New Note
        </button>
      </div>

      {/* Filter & Search Bar */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['All', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors',
                  categoryFilter === cat
                    ? 'bg-primary text-white border-primary'
                    : 'bg-bg text-body border-border hover:text-heading'
                )}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              size={16}
              strokeWidth={1.8}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter notes..."
              className="w-full rounded-xl border border-border bg-bg pl-9 pr-3 py-2 text-xs text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <Card>
          <EmptyState
            icon={NotebookPen}
            title="No experiment notes found"
            description="Create a note to record observations or capture a live sensor snapshot."
            action={
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
              >
                <Plus size={15} strokeWidth={1.8} />
                Add First Note
              </button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredNotes.map((note) => (
            <Card key={note.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                      CATEGORY_BADGE[note.category]
                    )}
                  >
                    {note.category}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(note)}
                      aria-label="Edit note"
                      className="rounded-lg p-1.5 text-muted hover:text-primary hover:bg-primary-light transition-colors"
                    >
                      <Edit2 size={15} strokeWidth={1.8} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeNote(note.id)}
                      aria-label="Delete note"
                      className="rounded-lg p-1.5 text-muted hover:text-danger hover:bg-danger-light transition-colors"
                    >
                      <Trash2 size={15} strokeWidth={1.8} />
                    </button>
                  </div>
                </div>

                <h3 className="font-heading text-base font-semibold text-heading mt-3">
                  {note.title}
                </h3>
                <p className="text-sm text-body mt-1.5 leading-relaxed whitespace-pre-line">
                  {note.body}
                </p>

                {note.sensor_snapshot && (
                  <div className="mt-4 rounded-xl bg-bg border border-border p-3">
                    <p className="text-[11px] font-semibold text-heading uppercase tracking-wider mb-1.5">
                      Sensor Snapshot
                    </p>
                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div>
                        <span className="text-muted block text-[11px]">Wave</span>
                        <span className="font-semibold text-heading">
                          {note.sensor_snapshot.wave_height_cm} cm
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Power</span>
                        <span className="font-semibold text-success">
                          {note.sensor_snapshot.power_w} W
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Voltage</span>
                        <span className="font-semibold text-primary">
                          {note.sensor_snapshot.voltage_v} V
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Current</span>
                        <span className="font-semibold text-heading">
                          {note.sensor_snapshot.current_a} A
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Tilt</span>
                        <span className="font-semibold text-heading">
                          {note.sensor_snapshot.tilt_deg}°
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block text-[11px]">Period</span>
                        <span className="font-semibold text-heading">
                          {note.sensor_snapshot.wave_period_s} s
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-border/70 flex items-center justify-between text-[11px] text-muted">
                <span>Created {formatDateTime(note.created_at)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-heading/35 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-2xl bg-surface border border-border shadow-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h2 className="font-heading text-lg font-bold text-heading">
                {editingNote ? 'Edit Note' : 'New Experiment Note'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-muted hover:text-heading"
              >
                <X size={18} strokeWidth={1.8} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-heading mb-1.5">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as NoteCategory)}
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-heading focus:border-primary focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-heading mb-1.5">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., High-swell generator efficiency run"
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-heading mb-1.5">
                  Observations
                </label>
                <textarea
                  required
                  rows={4}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Describe test conditions, buoy behavior, or hardware adjustments..."
                  className="w-full rounded-xl border border-border bg-bg px-3 py-2 text-sm text-heading placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none resize-none"
                />
              </div>

              {!editingNote && (
                <label className="flex items-center justify-between rounded-xl border border-border bg-bg px-3.5 py-2.5 cursor-pointer">
                  <div>
                    <span className="text-xs font-semibold text-heading block">
                      Attach live sensor snapshot
                    </span>
                    <span className="text-[11px] text-muted">
                      {latest
                        ? `Current: ${latest.wave_height_cm} cm, ${latest.voltage_v} V, ${latest.power_w} W`
                        : 'No live reading available'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={includeSnapshot}
                    onChange={(e) => setIncludeSnapshot(e.target.checked)}
                    className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                  />
                </label>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-body hover:bg-bg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingNote ? 'Save Changes' : 'Create Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
