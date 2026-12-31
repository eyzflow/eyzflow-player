# Changelog

## 0.22.0

- Long pauses (EYF-1176): a protected film no longer stops with error 6014 when its DRM licence runs out (3 hours by
  default, also while paused). The player loads the stream again where it was and asks for a new licence: at once while
  playing, else when the viewer plays or seeks. Audio, subtitles and speed stay, and no pre-roll plays again. Not on
  Safari's FairPlay yet, which doesn't report that a licence ran out.
- `getAuthorization` gives the player the viewer's current token for licences, session heartbeats, watched seconds and
  watch progress. Without it, they keep using `drmAuthorizationKey`, which may have run out after a long pause.
- A renewal refused because the viewer's access ended gives "Your access to this video has ended.".

## 0.21.0

- Highlight only (EYF-1103): `playback="highlight"` plays only the stream's highlight, the most catchy part marked in
  Stream → Signals, e.g. as a muted preview. It starts there, the seek bar covers only the highlight, and at its end
  playback pauses (`onHighlightEnd`) or starts it again with `features.loop`. It starts muted (`highlightMuted`). No
  ads, skip buttons, recap, end screen, Chromecast or saved progress. A stream without a highlight plays like any
  other; older players ignore the marker.
- `StreamSignalType` now includes `"highlight"`. Apps with an exhaustive map over it need an entry (`onSignal` never
  reports it).

## 0.20.0

- Starting quality (EYF-1003): `startBitrate`, or `startBitrate` in the player config, is the bitrate the player
  assumes before it has measured the network, so background and short videos can start at the top quality instead of
  opening blurry. Quality still adapts after the start, and `maxBitrate` still caps it.
  Ads start at the same quality: IMA is told to pick the ad's media file at or below that bitrate. A season recap's
  episode moments start at it too, within the recap's 720p.

## 0.19.0

- The recap's controls match the frosted glass player: sound and close in a glass group at the top right; back,
  play / pause and forward in a glass group with play the solid white button; Continue watching a glass pill that turns
  solid white when the recap ends (it was outlined, then purple).

## 0.18.0

- Subtitle size in Settings: Small, Medium, Large or Extra large, remembered in the viewer's browser. Shown when the
  stream has subtitles.
- Subtitles are larger by default and follow the player's size: about 5% of its height (no wider than 2.8% of its
  width), from 16 px up to 60 px, where they were 2.6% of the window's smaller side and at most 32 px.

## 0.17.0

- `onBack` shows a back button at the top left, before the title, in a glass circle the height of the buttons on the
  right; `backLabel` names it (default "Back"). It fades with the controls, and stays during an ad or an error, when
  there is no control bar. Apps that drew their own back button and title over the player can drop them.

## 0.16.1

- Paused mid-film there is one play button, the one in the panel (narrow players keep theirs in the middle). The large
  play button in the middle of the picture now shows only before the film starts.
- A toggle that is on (subtitles, casting) is a filled white button with a dark icon instead of an accent underline.

## 0.16.0

- Frosted glass controls. The film's title and a glass group of buttons (subtitles, settings, picture in picture,
  AirPlay, Cast, fullscreen) sit at the top; a glass panel at the bottom holds the time played and the time left
  either side of the seek bar, then volume, back / play / forward, and Recap, Episodes and Next episode. Settings opens
  downward under the top buttons. Paused mid-film, the picture dims behind a large play button. Narrow players
  (900 px and below) keep back / play / forward in the middle of the picture; short ones (under 340 px) keep them in
  the panel. Icons are line icons; the glass tint follows `theme.controlsBarColor`, and `theme.controlsScale` sizes
  the new controls. Existing `eyz-*` classes stay; new ones include `eyz-topbar`, `eyz-controls-panel`, `eyz-next`
  and `eyz-pause-scrim`. Apps that restyled the old bottom bar should check their overrides.
- While dragging the seek bar, and after a key seek until the pointer moves, the middle buttons fade so the frame is
  visible.

## 0.15.1

- Autoplay starts muted when the browser refuses sound (EYF-598). Chrome and others refuse to start a video with sound
  before the viewer has interacted with the page; the player stayed paused then. It now starts muted and shows a
  "Turn sound on" button (en, de, fr, nl) at the bottom left; one tap turns the sound on while playback carries on, and
  the button goes once the sound is on. Where sound is allowed, or the config starts muted anyway, nothing changes.
  The hook returns `autoplayMuted`.

## 0.15.0

- Control size (EYF-597): the config's `theme.controlsScale` (1–2, default 1) and the `controlsScale` prop size the
  control bar's icons and time text. At 1.5 the icons are 36 px, as Bitmovin drew them, and the text 19.5 px; buttons and
  the bar grow only once an icon no longer fits their 48 px, and subtitles, Skip intro, the Recap button, the ad
  countdown and the signal overlay move up with the bar. Capped at 1.15 on players narrower than 520 px. Absent or
  invalid is 1: existing configs look as before. The bar's tooltips and the settings menu (rows, text, icons, width)
  scale with it. Dev page: `?controlsScale=`.

## 0.14.2

- FairPlay with several keys plays in Safari (EYF-227). Our streams use one key per quality tier and one for audio;
  Safari failed with 3016 "Media failed to decode" (often after a single licence request) because Shaka's polyfills were
  installed per player and the legacy Apple FairPlay patch never. The loader now installs them once, before any player
  or DRM query: `installAll()`, then `PatchedMediaKeysApple.install(true)` (Axinom, "FairPlay multi-key in Safari with
  Shaka Player"). No change outside Safari (the patch is a no-op without `window.WebKitMediaKeys`). On Safari the legacy
  path means temporary licence sessions only and no HDCP policy check.

## 0.14.1

- Playback errors say why (EYF-227): a media element error (Shaka 3016) carries the element's error code, the
  platform's extended code and its message ("EYZFlow Player error 3016 (media 3 MEDIA_ERR_DECODE, extended …)"), other
  errors their plain data. Analytics store it as the error message and `onError` gets it, so Safari's FairPlay failures
  can be read from the logs.

## 0.14.0

- Episodes (EYF-557): on an episode, a Next episode button in the control bar (pointing at it shows the next episode)
  and an Episodes panel with the series' seasons and episodes; the end screen's "Up next" takes the next episode when
  the app passes none; Shift+N / Shift+P. The player finds the episodes itself from `catalogueId` and `storefrontId`,
  or takes `episodes`; a picked episode plays in place after `onEpisodeChange`, which can prevent it.
- Season recaps play their episodes' moments (EYF-542): with recap video on, a "Previously" slide that names its
  episode (`&s=`) plays that episode's moment from a second, muted player; a slide that cannot play keeps its still.

## 0.13.2

- Recap video moments play in `preferredAudioLanguage` when the stream has it (EYF-539), as on iOS and Flutter; the
  viewer's own audio comes back when the recap closes.

## 0.13.1

- The prominent Recap button after a long break now says "Catch up" in English instead of "Catch up on the story",
  the same on every EYZFlow player (Apple TV cut the longer text short). German, French and Dutch are unchanged.

## 0.13.0

- Recap with video (EYF-531): `recapVideo` / `features.recapVideo` play each slide's moment of the film from the main
  stream on its photo, muted, fading in over the still once it plays, never past the viewer's position. Closing puts
  the film back where the viewer was. While it plays, the player reports nothing: no watch progress, analytics, royalty
  seconds, signals or time updates, and no ad break starts. Stills stay for season recaps, slides without their own
  `#t`, streams with ads and reduced motion. Off by default.
  While the recap plays, quality is capped at 720p, and the next slide's moment (its first 4 seconds, video and audio)
  is preloaded into the HTTP cache so its seek doesn't wait on the network.
  Its sound: muted by default; `recapSound` / `features.recapSound` start it at 30% volume, fading in and out per
  slide. A speaker button in the recap (and M) toggles it, remembered on the device over the default.
- The Recap button over the video now shows only for the first 20 seconds after a resume (prominently after a long
  break) or at the start of an episode with a season recap. Otherwise a recap is offered by a Recap icon in the control
  bar, beside the other icon buttons; the button no longer shows whenever the film is paused.

## 0.12.1

- Recap language (EYF-534): the app's `preferredSubtitleLanguage` and `preferredAudioLanguage` now come before the
  browser's languages, so an app set to German shows the German recap in an English browser. Before, the browser's
  language won whenever the stream had a recap in it. Applies to the player and to `findRecapOffer`. The recap's
  buttons and texts (Back, Next, Close recap, the Recap button) now follow the recap's language, or the app's, instead
  of the browser's.

## 0.12.0

- Recap from the app's film page (EYF-534): new `findRecapOffer({ streamId, position, completed, lastWatchedAt, … })`
  says whether a Recap button next to "Continue watching" makes sense, by the player's own rules (5 minutes in, at least
  2 slides up to there, prominently after 3 or more days, never once finished or without a recap). New
  `openRecapOnStart`: the player opens the recap as soon as the film stands at its start position, once per stream and
  only in the first seconds of playback; closing it plays on. Dev page: `?openRecap=1`.

## 0.11.2

- Recap (EYF-531): a new look, a stack of photos. Each slide's picture lands as a photo from the side the slideshow
  travels, tilted, settles slightly turned and floats gently while the slide lasts. The photos before stay fanned out
  behind it, darker the further back, and the oldest fades away. A blurred glow of the current picture tints the whole
  slideshow, and the title and text slide in over the stack at the bottom left, told as a story: no slide numbers. Going back lands the
  photo from the other side. Pausing stops the movement. With reduced motion the photos change in place and the text
  fades in.
- Recap button: now over the video, shaped like the Skip intro button, instead of an icon in the control bar. It shows
  only when a recap helps: from 5 minutes in with at least 2 slides so far, while paused or while the controls show;
  never before the film starts, while playing with the controls hidden, once the film is finished, or with a skip
  button showing. New `lastWatchedAt`: resuming 3 or more days later, it shows prominently ("Catch up on the story")
  for the first 20 seconds. New `seasonRecap` (a recap VTT URL): at the start of an episode it offers the episodes
  before ("Previously"), prominently at first.

## 0.11.1

- Recap (EYF-531): a recap shows at most 12 slides. Recaps now carry about one slide per 3.5 minutes of film (up to
  40), so past 12 slides up to the viewer's position the player keeps every slide from the last 15 minutes and fills
  the rest with the earlier slides that matter most (`&p=1`–`3` after `#t` on the picture line, 3 = a turning point;
  missing counts as 1; the later one wins a tie), shown in film order. Up to 12, all show as before. Files without
  `&p=` still work.

## 0.11.0

- Recap (EYF-531): a Recap button in the control bar plays the story so far as a slideshow (still, title and a few
  lines per slide) over the paused film, from the stream's `recaps/index.json` on the stream CDN in the viewer's
  language. It shows only once the viewer is past the first slide's moment, and only the slides up to where they
  are. ← / → step, Space pauses, Esc or "Continue watching" goes back and plays on. New props `recap`
  (`true` by default, a VTT URL, or `false`), `onRecapOpen` and `onRecapClose`; `features.recap: false` in the
  config turns it off. A stream without a recap is unchanged and logs nothing. The VTT is never added to the video,
  so subtitles are untouched.

## 0.10.1

- Forced subtitles (EYF-520): forced tracks (DASH role `forced-subtitle`, HLS `FORCED=YES`: only the lines in another
  language than the audio) are no longer listed in the subtitle menu, and they play whenever full subtitles are off.
  Off now selects the forced track in the audio's language instead of nothing, and it follows an audio switch. Before,
  the menu showed the forced track as the active subtitle and Off took its lines away. The same holds while casting.

## 0.10.0

- Watch progress (EYF-493): with `catalogueId`, the player saves where the viewer is for "Continue watching". With
  `drmAuthorizationKey` and `storefrontId` it sends `PUT /watch-history` itself: at most every 10 s while playing, at
  once on a pause or a seek, when the page is hidden or closes, and as completed at the end or from 95 %. The player
  config's `watchProgress.completedPercent` (50–100) changes that share; 100 means only the end. While casting, the
  TV's position is saved. Ads save nothing, and nothing is saved before playback reaches `startTime`.
  `watchProgressStore` sends it to the app's own store instead, as on iOS and Flutter; `null` turns it off. Apps that
  save progress themselves should stop once they pass `catalogueId`.

## 0.9.2

- Chromecast (EYF-478): stopping casting now keeps the subtitle (or subtitles off) and audio language last on on the
  TV, whether the viewer picked them in the browser's menus or on the TV's own menu. Audio prefers the same label, so
  German 5.1 stays German 5.1 where the film also has German stereo. A language the browser's stream lacks leaves the
  browser's track as it was. Before, the browser went back to the tracks it had before casting.

## 0.9.1

- Chromecast (EYF-477): a player config with no Cast receiver id now casts through the EYZFlow receiver (`A534F914`)
  instead of Google's default receiver, which can't send the DRM `access-token`, so protected films didn't play on the
  TV. A config that names its own receiver keeps it.

## 0.9.0

- Chromecast (EYF-475): the Cast button now plays the film on the TV. It sends the EYZFlow receiver the stream's DASH
  manifest, the Widevine licence URL and the browser's `access-token`, from where the viewer is, with the subtitle and
  audio language on in the browser. While casting, play, pause, seek, volume and the time drive the TV, and the
  Subtitles/CC and Audio menus list the TV's tracks and switch them there. Stopping casting resumes in the browser at
  the TV's position. Before, the button only opened a Cast session, so nothing played and the menus kept switching
  the browser's video. The new `title` and `poster` props name the film on the TV and in the Cast media controls (a
  film picked from the end screen uses its own).
- Audio menu: the settings menu has an Audio entry when the film has more than one audio language. Picking a quality
  keeps the audio language.
- Error messages (EYF-472): the error screen and `onError` name EYZFlow Player and the error code
  (`EYZFlow Player error 1001`) instead of passing on Shaka's own text (`Playback error 1001: Shaka Error 1001`). If
  the player library can't load, viewers see `EYZFlow Player couldn't start.` Analytics still record the full error.

## 0.8.3

- Safari resume (EYF-464): a FairPlay film with a saved position opens there (`master.m3u8#t=<s>`) instead of
  seeking once the keys arrive, which froze Safari's HLS playback.
- Playback sessions: the heartbeat and the close no longer send `Content-Type: application/json` without a body. The
  API refused them (400), so sessions went stale and a closed player kept counting against the plan's stream limit.

## 0.8.2

- Safari DRM (EYF-464): protected streams on Safari play through Safari's own HLS playback, so the FairPlay licence
  request carries the playlist's `skd://` asset id. Through MediaSource the licence server refused it (Shaka error
  6007). On Safari, protected streams don't apply `maxBitrate` there.

## 0.8.1

- Safari DRM (EYF-464): protected streams play on Safari (macOS and iOS). Where FairPlay is the browser's only DRM, the
  player loads the stream's HLS playlist (`master.m3u8`), which carries the FairPlay key; every other browser keeps
  DASH (`manifest.mpd`), and clear streams always do.

## 0.8.0

- Royalty usage (EYF-231): with `offerId`, `drmAuthorizationKey` and `storefrontId`, the player reports the seconds
  the viewer watched to `playback-events` for licensor royalties: every 30 s while playing, on pause, at the end, when
  the page is hidden and when playback stops. Ads, pauses, seeks and stalls don't count, and it works whether playback
  analytics are on or not. Apps that send these events themselves should stop once they pass `offerId`.

## 0.7.0

- Back and forward buttons (EYF-229): back, play/pause and forward in the middle of the player, as on iOS. They show
  and hide with the control bar; `features.seekButtons: false` in the config turns them off.
- Seek steps (EYF-229): `seek.arrowKeySeconds` (← / →, default 5) and `seek.buttonSeconds` (the buttons and `j`/`l`,
  default 10) in the player config, 1–600 s. The `seekSteps` prop wins over the config.
- Quick ← / → presses add up (EYF-229): each press starts from where the last seek is heading, and ← / → also jump
  when the seek bar has focus (it used to move a tenth of a second there). The flash shows the total, e.g. "30 seconds",
  on the side it seeks to.
- End screen (EYF-230): at the closing credits the video now plays on full size behind the end screen; `shrinkVideo`
  (prop or config) is off by default. With it on, the corner video is sized to the picture (about 42% of the player's
  width, at most 44% of its height) instead of a third of the player with its black bars, and "Up next" stays beside it.

## 0.6.0

- YouTube-style controls (EYF-228): a thin seek bar in the accent color with a scrubber and a time tooltip on hover
  (the thumbnail when the stream has them), larger white icons with tooltips, and a volume slider that slides out on
  hover. A CC button turns subtitles on and off.
- Settings menu (EYF-228): the gear holds Subtitles/CC, Playback speed (0.25–2×, new) and Quality, in place of the two
  dropdowns. The controls stay up while it is open.
- Click the video to play or pause, double-click for fullscreen; a play button in the middle before the first play,
  and a short icon in the middle on play, pause, seek and volume.
- Keyboard shortcuts with the player focused: `k`/space, `j`/`l` (10 s), ←/→ (5 s), ↑/↓ (volume), `m`, `f`, `c` and
  `0`–`9`. None act during an ad, the end screen or the app's overlay.

## 0.5.0

- Start position (EYF-227): `startTime` starts the stream at a point, e.g. to resume where the viewer left off.
- Languages (EYF-227): `preferredAudioLanguage` picks the audio and `preferredSubtitleLanguage` shows subtitles from
  the start when the stream has them. Region and two- or three-letter codes don't matter (`de`, `de-DE`, `deu`).
- Quality cap (EYF-227): `maxBitrate`, or `maxBitrate` in the player config, caps the bitrate the player picks.
- Seek bar thumbnails (EYF-227): hovering or dragging the seek bar shows the frame there, from the stream's
  `thumbnails/thumbnail.vtt` or a track the app names with `thumbnails`. `features.thumbnails: false` turns them off.
- Playback callbacks (EYF-227): `onTimeUpdate`, `onPause`, `onSeeked` and `onEnded`, for watch progress and
  "Continue watching" in the app. None fire during an ad.
- Fix: with a `configId`, the stream never loaded (the player waited for the config without a video element and did not
  try again once it had one). It now loads once the config is in.
- Phone width: below 520px the volume slider, quality menu and picture-in-picture button make way, so subtitles, cast
  and fullscreen stay on screen (they ran off the edge).
- Removed the deprecated `EyzflowPlayer`, `EyzflowPlayerProps` and `EyzflowPlayerAnalyticsOptions` names (renamed in
  0.4.0); use `EYZFlowPlayer`, `EYZFlowPlayerProps` and `EYZFlowPlayerAnalyticsOptions`.

## 0.4.0

- Renamed (EYF-225): `EyzflowPlayer`, `EyzflowPlayerProps` and `EyzflowPlayerAnalyticsOptions` are now
  `EYZFlowPlayer`, `EYZFlowPlayerProps` and `EYZFlowPlayerAnalyticsOptions`, matching the product name. The old names
  still work and are marked deprecated; they are removed in 0.5.0. The package name and `eyzflow-player/style` are
  unchanged.

## 0.3.0

- Skip intro, recap and credits (EYF-213): while playback is in one of the stream's signals (Stream → Signals in the
  dashboard), a "Skip intro", "Skip recap" or "Skip credits" button over the video seeks to its end. It takes the
  config's theme; text in en, de, fr and nl. `features.skipButtons: false` hides it. `onSignal` reports entering and
  leaving a signal.
- `skipButtonTypes` (EYF-223): the skip button per signal type, from the player config or inline. By default intro,
  recap and opening credits; no "Skip credits" over the closing credits unless `closingCredits: true`.
- `renderOverlay` (EYF-218): the app's own UI inside the player at a signal or after the end, e.g. similar films at
  the closing credits. It stays in fullscreen, sits under the control bar, hides during ads, and gets `skip`, `seek`,
  `play`, `pause` and `dismiss`.
- `endScreen` (EYF-220): a Netflix-style end screen from the films the app passes. At the closing credits the video
  shrinks into a corner, "Up next" counts down and plays the next stream, and a picked film plays in place
  (`onSelect`, which can prevent it). Customizable through the theme, `eyz-end-screen…` classes, `className`, `title`
  and `renderItem`. The player config's `features.endScreen` and `endScreen` settings apply. Texts in en, de, fr, nl.
  A stream without a closing credits signal gets it `secondsBeforeEnd` seconds before the end (default 20).
- A new `streamId` now waits for the previous Shaka player's teardown before loading; switching streams could hang
  before.

## 0.2.0

- Playback sessions for a plan's stream and device limits: with `storefrontId`
  and the viewer's `drmAuthorizationKey`, the player opens a session before
  loading, heartbeats it while playing and closes it on leaving. Refusals come
  to `onLimitReached` (`STREAM_LIMIT`, `DEVICE_LIMIT`, `DEVICE_REVOKED`,
  `SESSION_REVOKED`, `PLAYBACK_SESSION_ENDED`). `deviceName` names the device.
- The player key check: `playerKey` (`pk_…`) is checked for this site before
  playing; a refusal comes to `onLicenseError`. With the key's analytics on,
  the player reports startup time, buffering, quality and errors (`analytics`,
  optional CMCD).
- Ads from the player config (`features.ads`, `ads.adTagUrl`) through Google
  IMA: at the stream's SCTE-35 ad break markers (a pre-roll at the start,
  mid-rolls when playback reaches them, each once, none when passed by
  seeking), otherwise as the tag schedules them. No ads while casting or on
  AirPlay; a failed or empty tag plays the content. Controls are hidden during
  an ad, and analytics leave ad time out.
- Ads follow the viewer's plan: for a storefront viewer, the playback session
  says whether the plan includes ads (no ad request when it doesn't) and adds
  its targeting (`plan`, `access`) to the tag's `cust_params`. The session is
  now opened for clear streams too, so the plan's stream limits count them.
- A countdown before each mid-roll, "Ad in 5" … "Ad in 1" (en, de, fr, nl, by
  the browser's language), at the markers or a VMAP's mid-roll cue points.
  `features.adCountdown: false` turns it off; `ads.countdownSeconds` (1–30,
  default 5) sets its length.
- The package version (`0.2.0`) is sent with licence checks and analytics.

## 0.1.0

Not tagged: the player before this changelog. A Shaka-based React player for
EYZFlow streams with Widevine, PlayReady and FairPlay DRM, its look and
features from an EYZFlow player config, subtitles and quality selection,
Chromecast and AirPlay, and the embed page.
