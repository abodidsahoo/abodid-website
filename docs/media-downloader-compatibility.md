# macOS Quick Look compatibility

The interface provides a link field with an embedded Paste action and two
buttons: Download video (MP4) and Download audio (MP3). It always requests the
best available source quality. MP3 uses a 320 kbps output bitrate; this cannot
recover detail missing from a lower-quality source.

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
