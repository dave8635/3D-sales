import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileBox, Loader2, Upload, X } from 'lucide-react';
import ModelStage from './ModelStage.jsx';
import { CATEGORIES, PALETTE_PRESETS, formatBytes, paletteBackground, prettyFileName } from '../lib.js';

const MAX_BYTES = 30 * 1024 * 1024;
const EMPTY_FORM = {
  title: '',
  designer: '',
  category: 'Streetwear',
  description: '',
  pieces: '',
  tags: '',
  palette: ['#E2672B', '#292725', '#F2E8D7'],
};

async function isGlb(file) {
  try {
    const buffer = await file.slice(0, 12).arrayBuffer();
    if (buffer.byteLength < 12) return false;
    const bytes = new Uint8Array(buffer);
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    const version = new DataView(buffer).getUint32(4, true);
    return magic === 'glTF' && version === 2;
  } catch {
    return false;
  }
}

export default function PostModal({ onClose, onPosted }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef(null);
  const titleRef = useRef(null);
  const designerRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  }

  function updatePalette(index, value) {
    setForm((prev) => {
      const palette = [...prev.palette];
      palette[index] = value.toUpperCase();
      return { ...prev, palette };
    });
    if (error) setError('');
  }

  async function handleFile(candidate) {
    if (!candidate) return;
    if (dragging) setDragging(false);

    if (!/\.glb$/i.test(candidate.name)) {
      setError('Choose a .GLB file. Export your set as binary glTF first.');
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setError('That file is larger than 30 MB. Compress the GLB and try again.');
      return;
    }
    if (!(await isGlb(candidate))) {
      setError('That file is not a valid GLB model. Export it again as binary glTF (.glb).');
      return;
    }

    setError('');
    setFile(candidate);
    setPreviewUrl(URL.createObjectURL(candidate));
    setForm((prev) => (prev.title.trim() ? prev : { ...prev, title: prettyFileName(candidate.name) }));
  }

  function openPicker() {
    fileInputRef.current?.click();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const title = form.title.trim();
    const designer = form.designer.trim();

    if (!file) {
      setError('Add a .GLB model file before you publish.');
      return;
    }
    if (title.length < 2) {
      setError('Give your set a title with at least 2 characters.');
      titleRef.current?.focus();
      return;
    }
    if (designer.length < 2) {
      setError('Add the designer name with at least 2 characters.');
      designerRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const body = new FormData();
      body.append('model', file);
      body.append('title', title);
      body.append('designer', designer);
      body.append('category', form.category);
      body.append('description', form.description);
      body.append('pieces', form.pieces);
      body.append('tags', form.tags);
      body.append('palette', JSON.stringify(form.palette));

      const response = await fetch('/api/sets', { method: 'POST', body });
      let payload = {};
      try {
        payload = await response.json();
      } catch {
        // The server returned no JSON body.
      }
      if (!response.ok) {
        throw new Error(payload.error || 'The set could not be published. Try again.');
      }
      onPosted(payload);
    } catch (submitError) {
      setError(
        submitError.message === 'Failed to fetch'
          ? 'Could not reach the library. Check your connection and try again.'
          : submitError.message,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div className="post-modal" role="dialog" aria-modal="true" aria-labelledby="post-title">
        <button type="button" className="icon-btn post-close" onClick={onClose} disabled={submitting} aria-label="Close post form" ref={closeRef}>
          <X size={20} />
        </button>

        <div
          className={`post-stage ${dragging ? 'is-dragging' : ''}`}
          style={paletteBackground(form.palette, previewUrl ? 1 : 0.72)}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            handleFile(event.dataTransfer.files?.[0]);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,model/gltf-binary"
            className="visually-hidden"
            tabIndex={-1}
            onChange={(event) => {
              const next = event.target.files?.[0];
              event.target.value = '';
              handleFile(next);
            }}
          />

          <div className="post-stage-label">
            <span className="pill pill-light">
              <span className={`live-dot ${previewUrl ? 'is-live' : ''}`} />
              {previewUrl ? 'Live preview' : '3D model'}
            </span>
          </div>

          {previewUrl ? (
            <>
              <div className="post-model">
                <ModelStage
                  src={previewUrl}
                  alt="Live 3D preview of the model you selected"
                  interactive
                  autoRotate
                  exposure={1.2}
                  cameraOrbit="24deg 78deg 112%"
                  rotationPerSecond="12deg"
                  loading="eager"
                />
              </div>
              <div className="preview-bar">
                <span className="preview-check">
                  <CheckCircle2 size={18} />
                </span>
                <div className="preview-file">
                  <strong title={file?.name}>{file?.name}</strong>
                  <span>{formatBytes(file?.size)} · ready to publish</span>
                </div>
                <button type="button" className="btn btn-light btn-xs" onClick={openPicker} disabled={submitting}>
                  Replace
                </button>
              </div>
            </>
          ) : (
            <div className="drop-empty">
              <span className="drop-icon">
                <FileBox size={30} strokeWidth={1.6} />
              </span>
              <p className="drop-title">
                Drop your <strong>.GLB</strong> here
              </p>
              <p className="drop-copy">or choose a file from your computer. One binary glTF, up to 30 MB.</p>
              <button type="button" className="btn btn-light btn-sm" onClick={openPicker}>
                <Upload size={16} /> Choose .GLB file
              </button>
              <p className="drop-note">Export from Blender, CLO, Marvelous Designer or any tool that writes glTF Binary.</p>
            </div>
          )}

          {dragging && (
            <div className="drag-overlay">
              <Upload size={28} />
              <strong>Drop to {previewUrl ? 'replace' : 'preview'} your set</strong>
            </div>
          )}
        </div>

        <form className="post-form" onSubmit={handleSubmit} noValidate>
          <div className="post-head">
            <p className="eyebrow">Post a set</p>
            <h2 id="post-title">
              Put your look <em>on show.</em>
            </h2>
            <p className="post-sub">Add the rail card details. Everything can be edited before you publish.</p>
          </div>

          <div className="form-grid">
            <label className="field">
              <span className="field-label">
                Title <b>required</b>
              </span>
              <input
                ref={titleRef}
                type="text"
                value={form.title}
                maxLength={60}
                onChange={(event) => update('title', event.target.value)}
                placeholder="e.g. Saffron Shell Set"
                autoComplete="off"
                disabled={submitting}
              />
            </label>

            <label className="field">
              <span className="field-label">
                Designer <b>required</b>
              </span>
              <input
                ref={designerRef}
                type="text"
                value={form.designer}
                maxLength={40}
                onChange={(event) => update('designer', event.target.value)}
                placeholder="Your name or studio"
                autoComplete="organization"
                disabled={submitting}
              />
            </label>

            <label className="field">
              <span className="field-label">Category</span>
              <select value={form.category} onChange={(event) => update('category', event.target.value)} disabled={submitting}>
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label">
                Pieces <i>comma separated</i>
              </span>
              <input
                type="text"
                value={form.pieces}
                onChange={(event) => update('pieces', event.target.value)}
                placeholder="Jacket, Trousers"
                autoComplete="off"
                disabled={submitting}
              />
            </label>

            <label className="field field-wide">
              <span className="field-label">
                Description <i>optional</i>
              </span>
              <textarea
                rows={3}
                value={form.description}
                maxLength={600}
                onChange={(event) => update('description', event.target.value)}
                placeholder="What makes this set worth a closer look?"
                disabled={submitting}
              />
            </label>

            <label className="field">
              <span className="field-label">
                Tags <i>up to 8</i>
              </span>
              <input
                type="text"
                value={form.tags}
                onChange={(event) => update('tags', event.target.value)}
                placeholder="puffer, cargo, fw26"
                autoComplete="off"
                disabled={submitting}
              />
            </label>

            <div className="field">
              <span className="field-label">
                Palette <i>pick 3 colours</i>
              </span>
              <div className="palette-editor">
                <div className="palette-inputs">
                  {form.palette.map((color, index) => (
                    <label className="color-chip" key={index} style={{ background: color }}>
                      <input
                        type="color"
                        value={color}
                        onChange={(event) => updatePalette(index, event.target.value)}
                        aria-label={`Palette colour ${index + 1}`}
                        disabled={submitting}
                      />
                    </label>
                  ))}
                </div>
                <div className="palette-presets" aria-label="Palette presets">
                  {PALETTE_PRESETS.map((preset) => (
                    <button
                      type="button"
                      className="preset-btn"
                      key={preset.name}
                      onClick={() => {
                        setForm((prev) => ({ ...prev, palette: [...preset.colors] }));
                        if (error) setError('');
                      }}
                      disabled={submitting}
                      aria-label={`Use ${preset.name} palette`}
                      title={preset.name}
                    >
                      {preset.colors.map((color, index) => (
                        <span key={index} style={{ background: color }} />
                      ))}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <p className="form-error" role="alert">
              <AlertCircle size={16} /> {error}
            </p>
          )}

          <div className="post-foot">
            <p className="post-terms">Post only models you made yourself or have the right to share.</p>
            <div className="post-buttons">
              <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={17} className="spin" /> Publishing…
                  </>
                ) : (
                  <>
                    <Upload size={17} /> Publish set
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
