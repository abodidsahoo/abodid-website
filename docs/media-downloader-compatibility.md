# macOS Quick Look compatibility

Downloads run as background jobs on the local Node server. The page polls job
status, remembers the current job, and recovers its progress when reopened.
Switching applications or closing the browser tab does not cancel the job.
The local server must remain running; a server restart interrupts active work
and is reported as an error rather than false completion.

On localhost, completed files are saved directly to the current user's
Downloads folder, using a temporary file and atomic publication. Existing files
are never overwritten: duplicate names receive numbered suffixes. If writing to
Downloads is unavailable, the prepared file remains available as a browser
attachment. On a remote host, browser delivery requires the page to be open.
Scratch files and job status expire after 24 hours; copies in Downloads remain.
A hosted deployment requires a persistent Node worker, not an ephemeral
serverless request lifecycle.

## Audio quality

- A genuine native 320 kbps MP3 is preferred when offered. Otherwise the best
  available native MP3 is preserved at its actual bitrate, including 128 kbps or
  lower. Its compressed audio is copied without an additional lossy encode.
- If there is no native MP3, the best available audio source is converted with
  high-quality LAME VBR (`-q:a 0`). An explicitly selected bitrate is honoured.
  Converting AAC/M4A/Opus to MP3 is lossy; neither a higher output bitrate nor a
  conversion can recover detail absent from the source.
- The current audio-format controls also offer M4A. Supported AAC-LC is copied
  into M4A without re-encoding. If no compatible AAC stream is available, the
  fallback is AAC encoding, not a lossless copy. Copying AAC unchanged prevents
  additional loss but does not make the original AAC recording uncompressed or
  inherently lossless.

## Progress

The bar spans the link field's full width. Its percentage is an estimate of the
whole task, weighted across source lookup, downloading, conversion, verification
and saving. Download progress uses received bytes and upstream total/estimated
bytes; conversion uses FFmpeg's output timestamps and media duration. The meter
never moves backwards when estimates change and never reaches 100% before the
file is ready. With local automatic saving, 100% means the complete file has
been published in Downloads.

The displayed number interpolates between measured updates. It does not advance
on a timer independently of actual work. Unknown totals use an indeterminate
bar and a stage label; network stalls cannot honestly be shown as ongoing byte
progress. Reduced-motion preferences are respected. Cancellation terminates
active media processes and removes incomplete prepared files.

Quick Look compatibility is mandatory for video exports. There is no settings
control or stored preference. Legacy `quickLookCompatibility: false` requests
cannot bypass conversion. Old browser preferences are ignored.

For YouTube and Vimeo, the server inspects available source formats before
fetching media. It keeps the highest available resolution (or the requested height for legacy API callers), preferring H.264, then HEVC, within that resolution. It selects the highest-quality separate audio stream, preferring AAC when
quality is otherwise equal. It never substitutes a lower-resolution H.264
stream for a higher-resolution VP9/AV1 stream to avoid conversion.

The downloaded media is probed again before preparing the final MP4:

- H.264 with 8-bit 4:2:0 pixels is copied and tagged `avc1`.
- HEVC with 8- or 10-bit 4:2:0 pixels is copied and tagged `hvc1`.
- Other video is encoded as H.264 with 8-bit 4:2:0 pixels. Width, height and
  frame rate are retained; odd dimensions are padded to the next even value.
- Compatible AAC audio is copied; other audio becomes AAC-LC.
- MP4 metadata is moved to the beginning (`faststart`). The completed file is
  probed to reject unsupported codecs, missing tracks or reduced dimensions.

On macOS, the bundled FFmpeg first tests whether an actual VideoToolbox H.264
hardware session works. If it does, conversion uses hardware encoding with a
resolution/frame-rate-based high bitrate. If unavailable or an encode fails,
FFmpeg retries with libx264, CRF 18, medium preset. Conversion can take longer
than downloading and remains cancellable. Video conversion is lossy; compatible
streams are preserved without re-encoding. Unsupported HDR sources are tone
mapped to SDR BT.709 when converting to H.264; compatible HEVC HDR is preserved.

The conversion requires the existing `ffmpeg-static` dependency. Probing uses
an installed FFprobe when present, with bundled FFmpeg input inspection as the
fallback. Native codec availability and high-resolution HEVC playback still
depend on the receiving Mac and its macOS version.

Validation covers codec/resolution selection, byte-identical copied 4K video,
VP9 and AV1 conversion, software encoding, native Quick Look thumbnail generation
on macOS, and HEVC tagging. The native thumbnail tests run only on macOS.
