import { mediaKind } from "../../../lib/media/uploadPolicy";
import React, { useCallback, useRef, useState } from "react";
import {
  Building2,
  ChevronDown,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Heading,
  Highlighter,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  Link2,
  MessageSquareQuote,
  Minus,
  MoveVertical,
  Quote,
  SlidersHorizontal,
  Target,
  Trash2,
  Type,
  Upload,
  Users,
  Video,
} from "lucide-react";
import ContextualAltControl from "../../admin/ContextualAltControl";
import PhotoDetailsFields from "../../admin/PhotoDetailsFields";
import { DndContext, closestCenter, useDraggable } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BLOCK_DESCRIPTIONS, BLOCK_LABELS, BLOCK_TYPES, getPortfolioBlockSummary } from "../../../lib/portfolio/schema";

const Text = ({ label, value, onChange, rows = 1, placeholder = "" }) => (
  <label className="editor-field">
    <span>{label}</span>
    {rows > 1 ? (
      <textarea
        value={value || ""}
        rows={rows}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    ) : (
      <input
        value={value || ""}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    )}
  </label>
);

const COLUMN_ITEM_TYPES = [
  ["heading", "Heading"],
  ["text", "Text"],
  ["image", "Image"],
  ["button", "Button"],
  ["external_link", "External link"],
];
const INSERTABLE_BLOCK_TYPES = BLOCK_TYPES.filter((type) => type !== "link");
const MULTI_IMAGE_DISPLAY_MODES = [
  { value: "grid", label: "Grid" },
  { value: "lightbox", label: "Lightbox" },
];

export const BLOCK_ICONS = {
  body_text: Type,
  heading: Heading,
  two_columns: Columns2,
  quotation: Quote,
  highlight: Highlighter,
  testimonial: MessageSquareQuote,
  outcome: Target,
  collaborator: Users,
  organisation: Building2,
  single_image: ImageIcon,
  image_grid: LayoutGrid,
  image_gallery: Images,
  video_embed: Video,
  media_text: Columns2,
  link: Link2,
  external_link: Link2,
  divider: Minus,
  spacer: MoveVertical,
};

const columnItemLabel = (type) => (type === "link"
  ? "External link"
  : COLUMN_ITEM_TYPES.find(([itemType]) => itemType === type)?.[1] || "Element");

function createColumnItem(type) {
  return {
    id: globalThis.crypto?.randomUUID?.() || `column-${type}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    type,
    ...(type === "heading" || type === "text" || ["link", "external_link"].includes(type) ? { text: "" } : {}),
    ...(type === "image" ? { url: "", alt: "", caption: "" } : {}),
    ...(type === "button" ? { label: "", url: "" } : {}),
    ...(["link", "external_link"].includes(type) ? { url: "" } : {}),
  };
}

function normalizeColumn(column, index) {
  if (Array.isArray(column?.items)) return { ...column, items: column.items };
  const legacyItems = [];
  if (column?.heading) legacyItems.push({ ...createColumnItem("heading"), text: column.heading });
  if (column?.text) legacyItems.push({ ...createColumnItem("text"), text: column.text });
  if (column?.linkText || column?.linkUrl) legacyItems.push({ ...createColumnItem("external_link"), text: column.linkText || "", url: column.linkUrl || "" });
  return { id: column?.id || `column-${index + 1}`, items: legacyItems };
}

function TwoColumnsFields({ columns, onChange, onChooseColumnMedia }) {
  const [activeColumn, setActiveColumn] = useState(0);
  const normalizedColumns = Array.from({ length: 2 }, (_, index) => normalizeColumn(columns?.[index], index));
  const updateItems = (items) => onChange(normalizedColumns.map((column, index) => (index === activeColumn ? { ...column, items } : column)));
  const column = normalizedColumns[activeColumn];
  const items = column.items || [];
  const updateItem = (itemIndex, patch) => updateItems(items.map((item, index) => (index === itemIndex ? { ...item, ...patch } : item)));
  const moveItem = (itemIndex, direction) => {
    const targetIndex = itemIndex + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const next = [...items];
    [next[itemIndex], next[targetIndex]] = [next[targetIndex], next[itemIndex]];
    updateItems(next);
  };

  return (
    <div className="portfolio-columns-editor">
      <div className="portfolio-column-selector" role="tablist" aria-label="Choose a portfolio column to edit">
        {normalizedColumns.map((item, index) => (
          <button
            key={item.id || index}
            type="button"
            role="tab"
            aria-selected={activeColumn === index}
            onClick={() => setActiveColumn(index)}
          >
            <strong>Column {index + 1}</strong>
            <small>{item.items?.length || 0} {item.items?.length === 1 ? "element" : "elements"}</small>
          </button>
        ))}
      </div>
      <div className="portfolio-column-fields" role="tabpanel" aria-label={`Column ${activeColumn + 1}`}>
        <div className="portfolio-column-element-toolbar">
          <strong>Add to Column {activeColumn + 1}</strong>
          <div>
            {COLUMN_ITEM_TYPES.map(([type, label]) => (
              <button key={type} type="button" onClick={() => updateItems([...items, createColumnItem(type)])}>
                + {label}
              </button>
            ))}
          </div>
        </div>
        <div className="portfolio-column-element-stack">
          {items.map((item, itemIndex) => (
            <section className="portfolio-column-element-card" key={item.id || itemIndex}>
              <header>
                <strong>{columnItemLabel(item.type)} {itemIndex + 1}</strong>
                <div>
                  <button type="button" onClick={() => moveItem(itemIndex, -1)} disabled={itemIndex === 0} aria-label="Move element up">↑</button>
                  <button type="button" onClick={() => moveItem(itemIndex, 1)} disabled={itemIndex === items.length - 1} aria-label="Move element down">↓</button>
                  <button type="button" className="danger" onClick={() => updateItems(items.filter((_, index) => index !== itemIndex))} aria-label="Delete element">×</button>
                </div>
              </header>
              {item.type === "heading" && <Text label="Heading" value={item.text} onChange={(text) => updateItem(itemIndex, { text })} />}
              {item.type === "text" && <Text label="Text" value={item.text} rows={5} placeholder="Use **bold**, *italic* and [link text](https://…)" onChange={(text) => updateItem(itemIndex, { text })} />}
              {item.type === "image" && (
                <>
                  <div className="pe-column-url-row">
                    <Text label="Image URL" value={item.url} placeholder="https://example.com/image.jpg" onChange={(url) => updateItem(itemIndex, { url })} />
                    {onChooseColumnMedia && (
                      <button
                        type="button"
                        className="media-choice-button"
                        onClick={() => onChooseColumnMedia({ columnIndex: activeColumn, itemIndex })}
                      >
                        Choose from library
                      </button>
                    )}
                  </div>
                  <div className="field-row">
                    <Text label="Alt text" value={item.alt} onChange={(alt) => updateItem(itemIndex, { alt })} />
                    <Text label="Caption" value={item.caption} onChange={(caption) => updateItem(itemIndex, { caption })} />
                  </div>
                  <PhotoDetailsFields value={item} onChange={(patch) => updateItem(itemIndex, patch)} />
                </>
              )}
              {item.type === "button" && (
                <div className="field-row">
                  <Text label="Button label" value={item.label} onChange={(label) => updateItem(itemIndex, { label })} />
                  <Text label="URL" value={item.url} placeholder="https://example.com" onChange={(url) => updateItem(itemIndex, { url })} />
                </div>
              )}
              {["link", "external_link"].includes(item.type) && (
                <div className="field-row">
                  <Text label="Link label" value={item.text} onChange={(text) => updateItem(itemIndex, { text })} />
                  <Text label="URL" value={item.url} placeholder="https://example.com" onChange={(url) => updateItem(itemIndex, { url })} />
                </div>
              )}
            </section>
          ))}
          {!items.length && <p className="portfolio-column-empty">This column is empty. Add an element above.</p>}
        </div>
      </div>
    </div>
  );
}

function mediaDisplayName(item, index) {
  const explicitName = item.originalFilename || item.filename || item.name;
  if (explicitName) return explicitName;
  const path = String(item.url || item.storagePath || "").split(/[?#]/)[0];
  const filename = path.split("/").filter(Boolean).pop();
  if (!filename) return `Image ${index + 1}`;
  try { return decodeURIComponent(filename); }
  catch { return filename; }
}

function MediaField({ item, index, update, remove, dragHandle = null, sequenceLabel = "" }) {
  const displayName = mediaDisplayName(item, index);
  const kind = mediaKind(item);
  const isVideo = kind === "video";
  return (
    <div className="media-field">
      <div className="media-visual-column">
        <div className="media-field-preview-shell">
          {item.url
            ? (kind === "audio" ? <audio src={item.url} controls preload="metadata" aria-label={displayName} /> : kind === "document" ? <a href={item.url} target="_blank" rel="noopener noreferrer">{displayName}</a> : isVideo ? <video className="media-field-preview" src={item.url} controls muted playsInline draggable={false} /> : <img className="media-field-preview" src={item.url} alt="" draggable={false} />)
            : <div className="media-field-preview is-empty">No media yet</div>}
          {dragHandle}
          {sequenceLabel && <span className="media-sequence-number">{sequenceLabel}</span>}
        </div>
        <div className="media-source-details">
          <div className="media-source-name"><span>Name</span><strong title={displayName}>{displayName}</strong></div>
          <div className="media-source-url">
            {item.storagePath
              ? <><span>URL</span><a href={item.url} target="_blank" rel="noopener noreferrer" title={item.url}>{item.url}</a></>
              : <Text label="Media URL" value={item.url} placeholder="Paste an https:// image or video link" onChange={(url) => update(index, { sourceType: "external", url })} />}
          </div>
        </div>
      </div>
      <div className="media-details-column">
        <ContextualAltControl
          placementKey={item?.id ? `portfolio:media:${item.id}` : ""}
          area="portfolio"
          entityId={item?.id || ""}
          slot={`media-${index}`}
          imageUrl={item?.url || ""}
          objectKey={item?.objectKey || item?.storagePath || ""}
          defaultAlt={item?.defaultAlt || ""}
          value={item?.alt || ""}
          decorative={Boolean(item?.decorative)}
          context={{ caption: item?.caption || "", editorialContext: item?.credit || "" }}
          label="Alt text"
          onChange={({ alt, decorative }) => update(index, { alt, decorative })}
        />
        <Text label="Caption" value={item.caption} onChange={(caption) => update(index, { caption })} />
        {kind === "image" && <PhotoDetailsFields value={item} onChange={(patch) => update(index, patch)} />}
        <Text label="Credit" value={item.credit} onChange={(credit) => update(index, { credit })} />
        <button type="button" className="media-remove-button" onClick={() => remove(index)}>Remove media</button>
      </div>
    </div>
  );
}

function SortableMediaField({ item, index, sortId, update, remove }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: sortId });
  return (
    <div ref={setNodeRef} className={`media-sortable-item ${isDragging ? "is-dragging" : ""}`} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <MediaField
        item={item}
        index={index}
        update={update}
        remove={remove}
        sequenceLabel={`${index + 1}`}
        dragHandle={(
          <button
            ref={setActivatorNodeRef}
            type="button"
            className="media-sequence-handle"
            {...attributes}
            {...listeners}
            aria-label={`Drag item ${index + 1} to reorder`}
          >
            <GripVertical size={15} strokeWidth={1.7} aria-hidden="true" />
          </button>
        )}
      />
    </div>
  );
}

export function PortfolioImageUploader({
  hasImages = false,
  multiple = false,
  onUpload,
  disabled,
  emptyLabel,
  filledLabel,
  accept = "image/*,video/*",
}) {
  const inputRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadCount, setUploadCount] = useState(0);
  const [uploadError, setUploadError] = useState("");

  const handleFiles = useCallback(async (fileList) => {
    const selected = Array.from(fileList || []).filter(Boolean);
    const files = multiple ? selected : selected.slice(0, 1);
    if (!files.length || disabled || isUploading) return;
    setUploadError("");
    setIsDragOver(false);
    setIsUploading(true);
    setUploadCount(files.length);
    try {
      await onUpload(multiple ? files : files[0], 0, { inline: true });
    } catch (error) {
      setUploadError(error?.message || "Media upload failed. Please try again.");
    } finally {
      setIsUploading(false);
      setUploadCount(0);
    }
  }, [disabled, isUploading, multiple, onUpload]);

  const openPicker = () => {
    if (disabled || isUploading) return;
    inputRef.current?.click();
  };

  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const files = event.dataTransfer.files;
    if (files?.length) handleFiles(files);
    else setIsDragOver(false);
  };

  const uploadingLabel = multiple && uploadCount > 1 ? `Uploading ${uploadCount} files…` : "Uploading media…";
  const idleLabel = hasImages
    ? (filledLabel || (multiple ? "Add more media" : "Replace media"))
    : (emptyLabel || (multiple ? "Drop images or videos here" : "Drop an image or video here"));

  return (
    <div
      className={`portfolio-image-uploader ${hasImages ? "is-compact" : ""} ${isDragOver ? "is-drag-over" : ""} ${isUploading ? "is-uploading" : ""}`}
      onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); setIsDragOver(true); }}
      onDragEnter={(event) => { event.preventDefault(); event.stopPropagation(); setIsDragOver(true); }}
      onDragLeave={(event) => { event.preventDefault(); event.stopPropagation(); if (!event.currentTarget.contains(event.relatedTarget)) setIsDragOver(false); }}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled || isUploading}
        onClick={(event) => { event.currentTarget.value = ""; }}
        onChange={(event) => {
          const files = event.currentTarget.files;
          if (files?.length) handleFiles(files);
          event.currentTarget.value = "";
        }}
        hidden
      />
      <span className="portfolio-image-upload-icon" aria-hidden="true">
        <Upload size={15} strokeWidth={1.7} />
      </span>
      <div className="portfolio-image-upload-copy">
        <strong>{isUploading ? uploadingLabel : idleLabel}</strong>
        <span>{isUploading ? "Uploading…" : "JPEG, PNG, WebP, GIF, MP4, WebM, MOV"}</span>
      </div>
      <button type="button" className="quiet-button" onClick={openPicker} disabled={disabled || isUploading}>
        Upload
      </button>
      {uploadError && <p className="uploader-error-text" role="alert">{uploadError}</p>}
    </div>
  );
}

function MediaFields({ media, onChange, multiple = false, onUpload, onChooseMedia, onRemoveMedia, uploading, emptyUploadLabel, filledUploadLabel, mediaTypes = "visual" }) {
  const items = (Array.isArray(media) ? media : media ? [media] : [])
    .filter((item) => item && typeof item === "object");
  const sortIds = items.map((item, index) => `${item.id || item.storagePath || item.url || "media"}:${index}`);
  const update = (index, patch) => {
    const next = [...items];
    next[index] = { ...(next[index] || {}), ...patch };
    onChange(multiple ? next : next[0]);
  };
  const addLink = () => {
    if (!multiple && items[0]) onRemoveMedia?.(items[0]);
    const blank = { sourceType: "external", url: "", alt: "", caption: "", credit: "", focalX: 50, focalY: 50 };
    onChange(multiple ? [...items, blank] : blank);
  };
  const remove = (index) => {
    const removed = items[index];
    onRemoveMedia?.(removed);
    onChange(multiple ? items.filter((_, itemIndex) => itemIndex !== index) : null);
  };
  const reorder = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const oldIndex = sortIds.indexOf(active.id);
    const newIndex = sortIds.indexOf(over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    onChange(arrayMove(items, oldIndex, newIndex));
  };

  return (
    <div className="media-field-list">
      {multiple && items.length > 1 && (
        <div className="media-sequence-label">Drag the handle on any image to reorder the gallery.</div>
      )}
      {multiple ? (
        <DndContext collisionDetection={closestCenter} onDragEnd={reorder}>
          <SortableContext items={sortIds} strategy={verticalListSortingStrategy}>
            {items.map((item, index) => (
              <SortableMediaField key={sortIds[index]} item={item} index={index} sortId={sortIds[index]} update={update} remove={remove} />
            ))}
          </SortableContext>
        </DndContext>
      ) : (
        items.map((item, index) => (
          <MediaField key={item.id || index} item={item} index={index} update={update} remove={remove} />
        ))
      )}
      <PortfolioImageUploader
        hasImages={items.length > 0}
        multiple={multiple}
        onUpload={onUpload}
        disabled={uploading}
        emptyLabel={emptyUploadLabel}
        filledLabel={filledUploadLabel}
        accept={mediaTypes === "all" ? "" : "image/*,video/*"}
      />
      <div className="media-add-row is-secondary">
        <button type="button" className="media-choice-button" onClick={() => onChooseMedia?.({ multiple, mediaTypes, insertAt: multiple ? items.length : 0 })}>
          {items.length && !multiple ? "Replace from Media Library" : multiple ? "Add from Media Library" : "Choose from Media Library"}
        </button>
        <button type="button" className="media-choice-button" onClick={addLink}>
          {items.length && !multiple ? "Paste media URL" : "Add media URL"}
        </button>
      </div>
    </div>
  );
}

function MultiImageDisplayControl({ block, onChange }) {
  const settings = block.settings || {};
  const rawMode = settings.displayMode || (block.blockType === "image_gallery" || settings.lightbox ? "lightbox" : "grid");
  const displayMode = rawMode === "lightbox" ? "lightbox" : "grid";
  const updateMode = (nextMode) => {
    const { lightbox: _legacyLightbox, imageSize: _legacyImageSize, ...currentSettings } = settings;
    onChange({
      ...block,
      blockType: "image_grid",
      settings: { ...currentSettings, displayMode: nextMode, columns: Number(settings.columns) || 2 },
    });
  };
  const updateSetting = (patch) => onChange({ ...block, blockType: "image_grid", settings: { ...settings, displayMode, ...patch } });

  return (
    <section className="multi-image-display-control" aria-labelledby={`multi-image-display-${block.id}`}>
      <div className="multi-image-mode-row">
        <h4 id={`multi-image-display-${block.id}`}>Display style</h4>
        <div className="multi-image-mode-switch" data-active={displayMode} role="radiogroup" aria-label="Multi-image display style">
          {MULTI_IMAGE_DISPLAY_MODES.map((mode) => (
            <button
              type="button"
              role="radio"
              aria-checked={displayMode === mode.value}
              className={displayMode === mode.value ? "is-active" : ""}
              key={mode.value}
              onClick={() => updateMode(mode.value)}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>
      <details className="pe-block-settings-details">
        <summary>
          <SlidersHorizontal size={14} strokeWidth={1.7} aria-hidden="true" />
          <span>Display options</span>
          <ChevronDown size={14} strokeWidth={1.7} className="pe-details-chevron" aria-hidden="true" />
        </summary>
        <div className="multi-image-settings-row">
          {displayMode === "grid" && (
            <label className="editor-field">
              <span>Columns</span>
              <select value={Number(settings.columns) || 2} onChange={(event) => updateSetting({ columns: Number(event.target.value) })}>
                <option value="1">One</option>
                <option value="2">Two</option>
                <option value="3">Three</option>
              </select>
            </label>
          )}
          <label className="editor-field">
            <span>Width</span>
            <select value={settings.width || "wide"} onChange={(event) => updateSetting({ width: event.target.value })}>
              <option value="narrow">Narrow</option>
              <option value="standard">Standard</option>
              <option value="wide">Wide</option>
              <option value="full">Full</option>
            </select>
          </label>
          <label className="editor-field">
            <span>Spacing</span>
            <select value={settings.spacing || "default"} onChange={(event) => updateSetting({ spacing: event.target.value })}>
              <option value="compact">Compact</option>
              <option value="default">Default</option>
              <option value="spacious">Spacious</option>
            </select>
          </label>
          {displayMode === "grid" && (
            <label className="editor-field">
              <span>Image fit</span>
              <select value={settings.mediaFit || "cover"} onChange={(event) => updateSetting({ mediaFit: event.target.value })}>
                <option value="cover">Cover</option>
                <option value="contain">Contain</option>
              </select>
            </label>
          )}
        </div>
      </details>
    </section>
  );
}

function DraggableBlockPaletteButton({ paletteId, type, label, onAddBlock }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `block-palette:${paletteId}:${type}`,
    data: { kind: "block-palette", blockType: type },
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      className={isDragging ? "is-dragging" : ""}
      onClick={() => onAddBlock(type)}
      title={BLOCK_DESCRIPTIONS[type]}
      aria-label={`${label}. Click to append.`}
      {...attributes}
      {...listeners}
    >
      <span className="portfolio-block-palette-grip" aria-hidden="true" />
      <strong>{label}</strong>
      <span className="portfolio-block-palette-plus" aria-hidden="true">+</span>
    </button>
  );
}

export function PortfolioBlockInsertToolbar({ id, onAddBlock, types = INSERTABLE_BLOCK_TYPES, moreTypes = [], labels = {}, title = "Elements" }) {
  const paletteId = id || title.toLowerCase().replaceAll(" ", "-");
  return (
    <section id={id} className="portfolio-block-insert-toolbar" role="tabpanel" aria-labelledby="portfolio-add-block-title">
      <div className="portfolio-block-insert-heading">
        <h3 id="portfolio-add-block-title">{title}</h3>
      </div>
      <div className="portfolio-add-block-grid">
        {types.map((type) => <DraggableBlockPaletteButton key={type} paletteId={paletteId} type={type} label={labels[type] || BLOCK_LABELS[type]} onAddBlock={onAddBlock} />)}
      </div>
      {moreTypes.length > 0 && (
        <details className="portfolio-more-blocks">
          <summary>More elements</summary>
          <div className="portfolio-add-block-grid is-secondary">
            {moreTypes.map((type) => <DraggableBlockPaletteButton key={type} paletteId={`${paletteId}:more`} type={type} label={labels[type] || BLOCK_LABELS[type]} onAddBlock={onAddBlock} />)}
          </div>
        </details>
      )}
    </section>
  );
}

function extractBlockImages(block) {
  if (!block) return [];
  const content = block.content || {};
  const images = [];

  if (content.media) {
    if (Array.isArray(content.media)) {
      content.media.forEach((m) => {
        if (typeof m === "string" && m.trim()) images.push({ url: m.trim() });
        else if (m?.url) images.push(m);
      });
    } else if (typeof content.media === "string" && content.media.trim()) {
      images.push({ url: content.media.trim() });
    } else if (content.media?.url) {
      images.push(content.media);
    }
  }

  if (content.url && typeof content.url === "string" && !images.length) {
    const isImg = /\.(jpeg|jpg|gif|png|webp|avif|svg)(\?.*)?$/i.test(content.url) || content.url.includes("/images/") || content.url.includes("/covers/");
    if (isImg && block.blockType !== "video_embed") {
      images.push({ url: content.url, caption: content.caption, alt: content.alt });
    }
  }

  if (Array.isArray(content.columns)) {
    content.columns.forEach((col) => {
      if (Array.isArray(col?.items)) {
        col.items.forEach((item) => {
          if (item?.type === "image" && item.url) {
            images.push({ url: item.url, alt: item.alt, caption: item.caption });
          }
        });
      }
    });
  }

  return images;
}

export default function PortfolioBlockEditor({
  block,
  index,
  expanded,
  onToggle,
  onChange,
  onDuplicate,
  onDelete,
  onUpload,
  onChooseMedia,
  onRemoveMedia,
  uploading,
}) {
  const type = block.blockType;
  const summary = getPortfolioBlockSummary(block);
  const images = extractBlockImages(block);
  const hasImages = images.length > 0;
  const Icon = BLOCK_ICONS[type] || Type;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: block.id,
    data: {
      kind: "block-sort",
      blockType: type,
      label: BLOCK_LABELS[type],
      summary,
      position: index + 1,
    },
  });

  const updateContent = (patch) => onChange({ ...block, content: { ...block.content, ...patch } });
  const updateSettings = (patch) => onChange({ ...block, settings: { ...block.settings, ...patch } });
  const isMultiImage = ["image_grid", "image_gallery"].includes(type);
  const content = block.content || {};
  const label = isMultiImage && block.settings?.displayMode === "lightbox"
    ? "Gallery (Lightbox)"
    : BLOCK_LABELS[type] || type;

  let fields = null;
  if (type === "body_text") {
    fields = <Text label="Writing" value={content.text} rows={7} placeholder="Use **bold**, *italic* and [link text](https://…)" onChange={(text) => updateContent({ text })} />;
  } else if (type === "heading") {
    const level = Number(content.level) || 2;
    fields = (
      <div className="heading-block-editor">
        <div className="heading-level-selector-row">
          <div className="heading-level-segmented" role="group" aria-label="Heading level">
            <button
              type="button"
              className={`heading-level-pill ${level === 2 ? "is-active" : ""}`}
              onClick={() => updateContent({ level: 2 })}
            >
              <strong>H2</strong>
              <span>Section</span>
            </button>
            <button
              type="button"
              className={`heading-level-pill ${level === 3 ? "is-active" : ""}`}
              onClick={() => updateContent({ level: 3 })}
            >
              <strong>H3</strong>
              <span>Subsection</span>
            </button>
          </div>
        </div>
        <Text
          label="Heading text"
          value={content.text}
          placeholder={level === 2 ? "e.g. Methodology & Framework" : "e.g. Key Observations"}
          onChange={(text) => updateContent({ text })}
        />
      </div>
    );
  } else if (type === "two_columns") {
    fields = (
      <TwoColumnsFields
        columns={content.columns}
        onChange={(columns) => updateContent({ columns })}
        onChooseColumnMedia={(target) => onChooseMedia?.({ ...target, multiple: false })}
      />
    );
  } else if (type === "quotation") {
    fields = (
      <>
        <Text label="Quote" value={content.quote} rows={4} onChange={(quote) => updateContent({ quote })} />
        <Text label="Attribution" value={content.attribution} onChange={(attribution) => updateContent({ attribution })} />
      </>
    );
  } else if (type === "highlight") {
    fields = (
      <>
        <Text label="Title (optional)" value={content.title} placeholder="Key note" onChange={(title) => updateContent({ title })} />
        <Text label="Highlight" value={content.text} rows={3} onChange={(text) => updateContent({ text })} />
      </>
    );
  } else if (type === "testimonial") {
    fields = (
      <>
        <Text label="Section heading (optional)" value={content.heading} placeholder="Testimonial" onChange={(heading) => updateContent({ heading })} />
        <Text label="Quote" value={content.quote} rows={4} onChange={(quote) => updateContent({ quote })} />
        <div className="field-row">
          <Text label="Name" value={content.name} onChange={(name) => updateContent({ name })} />
          <Text label="Role / organisation" value={content.role} onChange={(role) => updateContent({ role })} />
        </div>
        <Text label="Link (optional)" value={content.link} placeholder="https://example.com" onChange={(link) => updateContent({ link })} />
      </>
    );
  } else if (type === "outcome") {
    fields = (
      <>
        <Text label="Small heading" value={content.heading} placeholder="Outcome" onChange={(heading) => updateContent({ heading })} />
        <Text label="Text" value={content.text} rows={4} placeholder="Add a few lines explaining the outcome." onChange={(text) => updateContent({ text })} />
      </>
    );
  } else if (type === "collaborator") {
    fields = (
      <>
        <Text label="Section heading (optional)" value={content.heading} placeholder="Collaborator" onChange={(heading) => updateContent({ heading })} />
        <div className="field-row">
          <Text label="Collaborator name" value={content.name} onChange={(name) => updateContent({ name })} />
          <Text label="Role" value={content.role} onChange={(role) => updateContent({ role })} />
        </div>
        <Text label="Link (optional)" value={content.url} placeholder="https://example.com" onChange={(url) => updateContent({ url })} />
      </>
    );
  } else if (type === "organisation") {
    fields = (
      <>
        <Text label="Section heading (optional)" value={content.heading} placeholder="Organisation" onChange={(heading) => updateContent({ heading })} />
        <div className="field-row">
          <Text label="Organisation name" value={content.name} onChange={(name) => updateContent({ name })} />
          <Text label="Location" value={content.location} onChange={(location) => updateContent({ location })} />
        </div>
        <Text label="Link (optional)" value={content.url} placeholder="https://example.com" onChange={(url) => updateContent({ url })} />
      </>
    );
  } else if (["single_image", "image_grid", "image_gallery"].includes(type)) {
    fields = (
      <>
        {isMultiImage && <MultiImageDisplayControl block={block} onChange={onChange} />}
        <MediaFields
          media={content.media}
          mediaTypes={type === "single_image" ? "all" : "visual"}
          multiple={type !== "single_image"}
          onChange={(media) => updateContent({ media })}
          onUpload={onUpload}
          onChooseMedia={onChooseMedia}
          onRemoveMedia={onRemoveMedia}
          uploading={uploading}
          emptyUploadLabel={isMultiImage ? "Drop images or videos for this gallery" : "Drop an image, video, audio file, or document"}
          filledUploadLabel={isMultiImage ? "Add more images or videos" : undefined}
        />
      </>
    );
  } else if (type === "video_embed") {
    fields = (
      <>
        <Text label="YouTube or Vimeo URL" value={content.url} placeholder="https://vimeo.com/…" onChange={(url) => updateContent({ url })} />
        <Text label="Caption" value={content.caption} onChange={(caption) => updateContent({ caption })} />
      </>
    );
  } else if (type === "media_text") {
    fields = (
      <>
        <MediaFields
          media={content.media}
          mediaTypes="all"
          emptyUploadLabel="Drop an image, video, audio file, or document"
          onChange={(media) => updateContent({ media })}
          onUpload={onUpload}
          onChooseMedia={onChooseMedia}
          onRemoveMedia={onRemoveMedia}
          uploading={uploading}
        />
        <Text label="Text" value={content.text} rows={6} onChange={(text) => updateContent({ text })} />
        <label className="editor-field">
          <span>Media side</span>
          <select value={content.mediaPosition || "left"} onChange={(event) => updateContent({ mediaPosition: event.target.value })}>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </label>
      </>
    );
  } else if (type === "link") {
    fields = (
      <div className="field-row">
        <Text label="Link text" value={content.text} onChange={(text) => updateContent({ text })} />
        <Text label="URL" value={content.url} placeholder="https://example.com" onChange={(url) => updateContent({ url })} />
      </div>
    );
  } else if (type === "external_link") {
    fields = (
      <>
        <Text label="Section heading (optional)" value={content.heading} placeholder="External link" onChange={(heading) => updateContent({ heading })} />
        <div className="field-row">
          <Text label="Link label" value={content.label} onChange={(label) => updateContent({ label })} />
          <Text label="URL" value={content.url} placeholder="https://example.com" onChange={(url) => updateContent({ url })} />
        </div>
      </>
    );
  } else if (type === "divider") {
    fields = <div className="portfolio-divider-editor-preview" aria-label="Divider preview"><span /></div>;
  } else if (type === "spacer") {
    fields = (
      <div className="portfolio-spacer-editor">
        <label className="editor-field">
          <span>Height · {Math.max(0, Number(content.height) || 0)}px</span>
          <input
            type="range"
            min="0"
            max="320"
            step="4"
            value={Math.max(0, Number(content.height) || 0)}
            onChange={(event) => updateContent({ height: Number(event.target.value) })}
          />
        </label>
        <label className="editor-field">
          <span>Exact px</span>
          <input
            type="number"
            min="0"
            max="480"
            step="4"
            value={Math.max(0, Number(content.height) || 0)}
            onChange={(event) => updateContent({ height: Math.min(480, Math.max(0, Number(event.target.value) || 0)) })}
          />
        </label>
      </div>
    );
  }

  return (
    <article
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
      className={`pe-block-card${expanded ? " is-expanded" : ""}${block.visible === false ? " is-hidden" : ""}${isDragging ? " is-dragging" : ""}`}
    >
      <header className="pe-block-header">
        <button
          ref={setActivatorNodeRef}
          type="button"
          className="pe-block-drag"
          {...attributes}
          {...listeners}
          aria-label={`Drag ${label} to reorder`}
        >
          <GripVertical size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>

        <button type="button" className="pe-block-toggle" aria-expanded={expanded} onClick={onToggle}>
          <span className="pe-block-index">{index + 1}</span>
          <span className="pe-block-icon" aria-hidden="true">
            <Icon size={16} strokeWidth={1.7} />
          </span>
          <span className="pe-block-copy">
            <strong>{label}</strong>
            <small>{summary}</small>
          </span>
          {hasImages && (
            <div className="pe-block-thumbs" aria-label={`${images.length} image${images.length === 1 ? "" : "s"}`}>
              {images.slice(0, 3).map((img, i) => (
                <span key={i} className="pe-block-thumb">
                  <img src={img.url || img} alt="" loading="lazy" draggable={false} />
                </span>
              ))}
              {images.length > 3 && (
                <span className="pe-block-thumb-more">+{images.length - 3}</span>
              )}
            </div>
          )}
        </button>

        <div className="pe-block-actions">
          <button
            type="button"
            className="pe-icon-btn"
            title={block.visible === false ? "Show block" : "Hide block"}
            aria-label={block.visible === false ? `Show ${label}` : `Hide ${label}`}
            onClick={() => onChange({ ...block, visible: block.visible === false })}
          >
            {block.visible === false ? <Eye size={15} strokeWidth={1.7} aria-hidden="true" /> : <EyeOff size={15} strokeWidth={1.7} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="pe-icon-btn"
            title="Duplicate block"
            aria-label={`Duplicate ${label}`}
            onClick={onDuplicate}
          >
            <Copy size={15} strokeWidth={1.7} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pe-icon-btn is-danger"
            title="Remove block"
            aria-label={`Remove ${label}`}
            onClick={onDelete}
          >
            <Trash2 size={15} strokeWidth={1.7} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pe-icon-btn"
            aria-label={expanded ? `Collapse ${label}` : `Expand ${label}`}
            aria-expanded={expanded}
            onClick={onToggle}
          >
            <ChevronDown size={16} strokeWidth={1.7} className="pe-block-chevron" aria-hidden="true" />
          </button>
        </div>
      </header>

      {expanded && (
        <div className="pe-block-body">
          {fields}
          {type !== "spacer" && !isMultiImage && (
            <details className="pe-block-settings-details">
              <summary>
                <SlidersHorizontal size={14} strokeWidth={1.7} aria-hidden="true" />
                <span>Layout &amp; spacing</span>
                <ChevronDown size={14} strokeWidth={1.7} className="pe-details-chevron" aria-hidden="true" />
              </summary>
              <div className="pe-block-settings-grid">
                <label>
                  Width
                  <select value={block.settings?.width || "wide"} onChange={(event) => updateSettings({ width: event.target.value })}>
                    <option value="narrow">Narrow</option>
                    <option value="standard">Standard</option>
                    <option value="wide">Wide</option>
                    <option value="full">Full</option>
                  </select>
                </label>
                <label>
                  Spacing
                  <select value={block.settings?.spacing || "default"} onChange={(event) => updateSettings({ spacing: event.target.value })}>
                    <option value="compact">Compact</option>
                    <option value="default">Default</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </label>
                {type === "two_columns" && (
                  <label>
                    Column gap
                    <select value={block.settings?.columnGap || 32} onChange={(event) => updateSettings({ columnGap: Number(event.target.value) })}>
                      <option value="16">Small</option>
                      <option value="32">Medium</option>
                      <option value="48">Large</option>
                      <option value="64">Extra large</option>
                    </select>
                  </label>
                )}
                {["single_image", "media_text"].includes(type) && (
                  <label>
                    Fit
                    <select value={block.settings?.mediaFit || "cover"} onChange={(event) => updateSettings({ mediaFit: event.target.value })}>
                      <option value="cover">Cover</option>
                      <option value="contain">Contain</option>
                    </select>
                  </label>
                )}
              </div>
            </details>
          )}
        </div>
      )}
    </article>
  );
}
