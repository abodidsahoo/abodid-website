import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Download, ExternalLink, File, FileImage, Music, X } from 'lucide-react';
import { mediaType } from '../../lib/media/libraryView';

const isPdf = (file) => /pdf/i.test(file?.mimeType || '') || /\.pdf(?:[?#]|$)/i.test(file?.objectKey || file?.name || '');

export default function MediaLibraryQuickLook({
    files,
    file,
    busy,
    isContainImage,
    fileKind,
    formatBytes,
    onSelect,
    onClose,
    onCopyLink,
    onDownload,
}) {
    const dialogRef = useRef(null);
    const titleId = useId();
    const index = files.findIndex((item) => item.objectKey === file.objectKey);
    const hasPrev = index > 0;
    const hasNext = index >= 0 && index < files.length - 1;
    const type = mediaType(file);
    const pdf = isPdf(file);
    const primarySrc = file.variants?.['1600']?.url || file.variants?.['800']?.url || file.publicUrl;
    const [loadState, setLoadState] = useState({ src: primarySrc, stage: 0 });
    const stage = loadState.src === primarySrc ? loadState.stage : 0;
    const fallbackSrc = primarySrc !== file.publicUrl ? file.publicUrl : '';
    const activeSrc = stage === 0 ? primarySrc : stage === 1 ? fallbackSrc : '';
    const failed = type === 'images' && !activeSrc;
    const contain = type === 'images' && !failed && isContainImage(file);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) dialog.showModal();
        return () => { if (dialog?.open) dialog.close(); };
    }, []);

    // Warm the next/previous image preview so stepping with arrow keys feels instant.
    useEffect(() => {
        const neighbors = [files[index + 1], files[index - 1]].filter((item) => item && mediaType(item) === 'images');
        const timers = neighbors.map((item) => {
            const url = item.variants?.['1600']?.url || item.variants?.['800']?.url || item.publicUrl;
            const img = new Image();
            img.decoding = 'async';
            img.src = url;
            return img;
        });
        return () => { timers.forEach((img) => { img.src = ''; }); };
    }, [files, index]);

    return (
        <dialog
            ref={dialogRef}
            className="media-quicklook-dialog"
            aria-labelledby={titleId}
            onCancel={(event) => { event.preventDefault(); onClose(); }}
            onClick={(event) => {
                if (event.target !== event.currentTarget) return;
                const box = event.currentTarget.getBoundingClientRect();
                if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
            }}
            onKeyDown={(event) => {
                if (event.key === 'ArrowLeft' && hasPrev) { event.preventDefault(); onSelect(files[index - 1]); }
                else if (event.key === 'ArrowRight' && hasNext) { event.preventDefault(); onSelect(files[index + 1]); }
                else if (event.key === ' ' && !event.target.closest('button, a, video, audio, iframe')) { event.preventDefault(); onClose(); }
            }}
        >
            <div className="quicklook-shell">
                <header className="quicklook-header">
                    <div className="quicklook-title">
                        <h3 id={titleId} title={file.name}>{file.name}</h3>
                        <span>{index >= 0 ? `${index + 1} of ${files.length}` : ''}{file.folderPath ? ` · ${file.folderPath}` : ''}</span>
                    </div>
                    <button type="button" className="icon-button" aria-label="Close preview" onClick={onClose}>
                        <X size={18} />
                    </button>
                </header>

                <div className="quicklook-stage">
                    {files.length > 1 && (
                        <button type="button" className="icon-button quicklook-nav is-prev" aria-label="Previous file" disabled={!hasPrev} onClick={() => onSelect(files[index - 1])}>
                            <ChevronLeft size={20} />
                        </button>
                    )}

                    <div className={`quicklook-media${contain ? ' is-contain' : ''}`}>
                        {type === 'images' ? (
                            failed ? (
                                <div className="quicklook-fallback">
                                    <FileImage size={48} aria-hidden="true" />
                                    <span>Preview unavailable</span>
                                </div>
                            ) : (
                                <img
                                    key={activeSrc}
                                    src={activeSrc}
                                    alt={file.altText || file.name || ''}
                                    decoding="async"
                                    onError={() => setLoadState({ src: primarySrc, stage: stage === 0 && fallbackSrc ? 1 : 2 })}
                                />
                            )
                        ) : type === 'videos' ? (
                            <video controls autoPlay playsInline preload="metadata" src={file.publicUrl} aria-label={file.name} />
                        ) : type === 'audio' ? (
                            <div className="quicklook-audio">
                                <Music size={48} aria-hidden="true" />
                                <audio controls preload="metadata" src={file.publicUrl} aria-label={file.name} />
                            </div>
                        ) : pdf ? (
                            <iframe src={file.publicUrl} title={file.name} />
                        ) : (
                            <div className="quicklook-fallback">
                                <File size={48} aria-hidden="true" />
                                <span>{fileKind(file)} file</span>
                            </div>
                        )}
                    </div>

                    {files.length > 1 && (
                        <button type="button" className="icon-button quicklook-nav is-next" aria-label="Next file" disabled={!hasNext} onClick={() => onSelect(files[index + 1])}>
                            <ChevronRight size={20} />
                        </button>
                    )}
                </div>

                <footer className="quicklook-footer">
                    <span className="quicklook-meta">
                        {fileKind(file)}{file.width && file.height ? ` · ${file.width} × ${file.height} px` : ''} · {formatBytes(file.fileSize)}
                    </span>
                    <div className="quicklook-actions">
                        <button type="button" className="secondary-button" onClick={onCopyLink}>
                            <Copy size={15} />Copy link
                        </button>
                        <button type="button" className="secondary-button" disabled={busy} onClick={onDownload}>
                            <Download size={15} />Download
                        </button>
                        <a className="primary-button" href={file.publicUrl} target="_blank" rel="noreferrer">
                            <ExternalLink size={15} />Open file
                        </a>
                    </div>
                </footer>
            </div>
        </dialog>
    );
}
