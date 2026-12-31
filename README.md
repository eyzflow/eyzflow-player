# EYZFlow Player (web)

React video player for EYZFlow streams, built on [Shaka Player](https://github.com/shaka-project/shaka-player). It plays DASH streams with Widevine, PlayReady and FairPlay DRM, and takes its look and features from an EYZFlow player config.

## Install

The package ships its TypeScript sources, so it installs straight from GitHub:

```bash
npm install github:eyzflow/eyzflow-player#v0.22.0
```

React 18 or later is a peer dependency. Releases are tagged; see the [CHANGELOG](CHANGELOG.md).

## Use

```tsx
import { EYZFlowPlayer } from "eyzflow-player";
import "eyzflow-player/style";

export function Watch() {
  return (
    <EYZFlowPlayer
      streamId="your-stream-id"
      configId="your-player-config-id"
      drmAuthorizationKey={drmKey}
    />
  );
}
```

| Prop | Type | Description |
| --- | --- | --- |
| `streamId` | `string` | The stream to play. Required. |
| `configId` | `string` | Player config to load from the EYZFlow API (theme and features). |
| `config` | `Partial<PlayerConfig>` | Config values that override the loaded or default config. |
| `playerKey` | `string` | The organisation's player key (`pk_…`, dashboard: Player → Keys). The player checks it for this site before playing; it also turns on playback quality analytics when the key has them on. |
| `analytics` | `boolean \| { cmcd?: boolean }` | Playback quality analytics with a player key. `false` turns them off. Default on. |
| `drmAuthorizationKey` | `string` | The viewer's authorization (`Bearer …`): DRM licences on protected streams, and the playback session with `storefrontId`. |
| `getAuthorization` | `() => string \| null \| Promise<string \| null>` | The viewer's current authorization, in the same form. Asked before each licence request and session heartbeat, and every minute, so a film left open for hours goes on after the first token ran out. A new value doesn't restart the film; a new `drmAuthorizationKey` does. See [Long pauses](#long-pauses). |
| `storefrontId` | `string` | The storefront the viewer watches on. With it the player opens a playback session: the plan's stream and device limits apply, and the plan decides whether ads play. |
| `deviceName` | `string` | Shown in the viewer's device list, e.g. "Living room". |
| `offerId` | `string` | The offer (film or episode) `streamId` plays. With `drmAuthorizationKey` and `storefrontId`, the player reports the seconds watched for licensor royalties. See [Royalties](#royalties). |
| `catalogueId` | `string` | The catalogue entry (film or episode) `streamId` plays. With it the player saves the viewer's position for "Continue watching". See [Watch progress](#watch-progress). |
| `watchProgressStore` | `WatchProgressStore \| null` | Where watch progress goes instead of the EYZFlow watch history. `null` saves nothing. |
| `isProtected` | `boolean` | Overrides the config's DRM setting. |
| `autoPlay` | `boolean` | Overrides the config's autoplay setting. |
| `controls` | `boolean` | Overrides whether the control bar is shown. |
| `fill` | `boolean` | Fill the parent element instead of keeping a 16:9 box. |
| `onReady` | `() => void` | Called when the stream is ready to play. |
| `onError` | `(msg: string) => void` | Called when loading or playback fails. |
| `onLicenseError` | `(error: PlayerLicenseError) => void` | The player key check refused this site or key. |
| `onLimitReached` | `(limit: PlaybackLimitError) => void` | A stream or device limit was reached, or the viewer was signed out on this device. |
| `onSignal` | `(signal: StreamSignal \| null) => void` | Playback entered an intro, recap or credits signal, or left one (`null`). See [Skip intro, recap and credits](#skip-intro-recap-and-credits). |
| `endScreen` | `EndScreenOptions` | A Netflix-style end screen with "Up next" and a row of films you pass. See [End screen](#end-screen). |
| `episodes` | `EpisodeItem[] \| false` | The series' episodes for the Next episode button, the Episodes panel and "Up next". Left out, the player finds them from `catalogueId` and `storefrontId`; `false` turns them off. See [Episodes](#episodes). |
| `onEpisodeChange` | `(episode, { source, preventDefault }) => void` | The viewer picked another episode. Without `preventDefault()` it plays in place. See [Episodes](#episodes). |
| `renderOverlay` | `(context: SignalOverlayContext) => ReactNode` | Your own UI over the player at a signal or after the end, e.g. similar films at the closing credits. See [Overlay](#overlay-at-the-credits). |
| `startTime` | `number` | Where `streamId` starts, in seconds, e.g. to resume. A film the end screen picks starts at the beginning. |
| `playback` | `"full" \| "highlight"` | `"highlight"` plays only the stream's highlight, e.g. as a muted preview. See [Highlight](#highlight-only). Default `"full"`. |
| `highlightMuted` | `boolean` | With `playback: "highlight"`: start the highlight muted. Default `true`; the viewer can always turn the sound on. |
| `onHighlightEnd` | `() => void` | With `playback: "highlight"`: the highlight played to its end and paused there. |
| `preferredAudioLanguage` | `string` | Audio language to start in when the stream has it (`"de"`, `"fr-BE"`, `"deu"` all match German). |
| `preferredSubtitleLanguage` | `string` | Subtitles shown from the start when the stream has them in this language; otherwise none. |
| `maxBitrate` | `number` | Highest bitrate the player picks, in bits per second (video and audio together). Wins over the config's `maxBitrate`. |
| `startBitrate` | `number` | The bitrate the player starts at, in bits per second, before it has measured the network, e.g. `20000000` for background videos. Wins over the config's `startBitrate`. See [Languages, quality and thumbnails](#languages-quality-and-thumbnails). |
| `controlsScale` | `number` | Size of the control bar's icons and text, 1–2 (1 = standard). Overrides `theme.controlsScale` in the config. See [Controls](#controls). |
| `seekSteps` | `{ arrowKeySeconds?, buttonSeconds? }` | How far ← / → (default 5) and the back and forward buttons, `j` and `l` (default 10) jump, in whole seconds (1–600). Wins over the config's `seek`. |
| `thumbnails` | `boolean \| string` | Seek bar thumbnails. `true` (default): the stream's own track; a string: the URL of a WebVTT sprite track; `false`: off. |
| `recap` | `boolean \| string` | The Recap button: the story so far as slides. `true` (default): the stream's own recap, if it has one; a string: the URL of a recap VTT; `false`: off. See [Recap](#recap). |
| `onRecapOpen` | `(recap: { language, title, slides }) => void` | The viewer opened the recap (the film pauses). `slides`: how many show. |
| `lastWatchedAt` | `string \| number \| Date` | When the viewer last watched this film. Resuming 3 or more days later, the Recap button shows prominently. |
| `recapVideo` | `boolean` | The recap plays each slide's moment of the film on its photo instead of the still (see Recap). Overrides the config's `features.recapVideo`; default off. |
| `recapSound` | `boolean` | With `recapVideo`, whether the film's sound plays quietly under the moments when the viewer never chose (the recap's speaker button toggles it, remembered per device). Overrides `features.recapSound`; default off. |
| `seasonRecap` | `string` | The URL of a recap VTT of the episodes before, offered at the start of this episode. |
| `openRecapOnStart` | `boolean` | Open the film's recap as soon as it stands at its start position, e.g. after a Recap button on your film page. See [A Recap button on your film page](#a-recap-button-on-your-film-page). |
| `onRecapClose` | `() => void` | The viewer closed the recap; the film plays on. |
| `onTimeUpdate` | `(time: number, duration: number) => void` | About four times a second while the content plays, and after a seek. Not during an ad. |
| `onPause` | `(time: number) => void` | The viewer paused (not an ad break or the end). |
| `onSeeked` | `(time: number) => void` | A seek finished at `time`. |
| `onEnded` | `() => void` | The stream played to its end. |

See [`sample-config.json`](sample-config.json) for the shape of a player config.

## Controls

The control bar follows the layout viewers know from YouTube: a thin seek bar in the theme's `accentColor` with a time tooltip (or the thumbnail) on hover, then play, volume (the slider slides out on hover) and time on the left, and subtitles, settings, picture in picture, AirPlay, cast and fullscreen on the right. The settings menu holds Subtitles/CC, Audio (when the film has more than one language), Playback speed (0.25–2×) and Quality; `features.captions` and `features.qualitySelector` hide their entries.

Back, play/pause and forward buttons sit in the middle of the player, as on iOS, and show and hide with the control bar; `features.seekButtons: false` turns them off.

**Control size:** the config's `theme.controlsScale` (1–2, default 1) sizes the control bar's icons and time text; the `controlsScale` prop wins over it. At 1.5 the icons are 36 px (Bitmovin's size) and the text 19.5 px; buttons and the bar only grow once an icon no longer fits their 48 px, and subtitles, Skip intro and the Recap button move up with the bar. The bar's tooltips and the settings menu scale with it. On a player narrower than 520 px the size is capped at 1.15 so the bar still fits. Anything other than a number in range counts as 1. Dev page: `?controlsScale=1.5`.

Clicking the video plays or pauses it and double-clicking goes fullscreen. With the player focused:

| Key | Action |
| --- | --- |
| `k` or space | Play / pause |
| `j` / `l` | Back / forward 10 s (`seek.buttonSeconds`) |
| ← / → | Back / forward 5 s (`seek.arrowKeySeconds`), also on the seek bar |
| ↑ / ↓ | Volume up / down |
| `m` | Mute |
| `f` | Fullscreen |
| `c` | Subtitles on / off |
| `0`–`9` | Jump to 0–90 % |

Quick presses add up: each starts from where the last seek is heading. The remote config's `seek.arrowKeySeconds` and `seek.buttonSeconds` (1–600, defaults 5 and 10) set the steps, and the `seekSteps` prop wins over them.

Clicks and keys don't act during an ad, the end screen or the app's overlay.

## Languages, quality and thumbnails

- **Languages:** the language props are read when a stream loads, so changing them doesn't restart playback. The viewer can still switch subtitles with the CC button or under Settings → Subtitles/CC.
- **Quality:** `maxBitrate` (or the config's `maxBitrate`) caps the renditions the player picks, e.g. `5000000` for 5 Mbps. Renditions above it are not offered under Settings → Quality either.
- **Starting quality:** before it has measured the network, the player assumes about 1 Mbps, so a stream opens at a low rendition and sharpens over the first seconds. Short or looping background videos show that every time. `startBitrate` (or the config's `startBitrate`) is the bitrate it assumes instead, e.g. `20000000` starts at the top rendition. Quality still adapts once the first segments are measured, so a slow connection steps down instead of stalling, and `maxBitrate` still caps it. On Safari, protected streams play through Safari's own HLS playback, which picks its own start. Ads follow it too: IMA plays the ad's media file at or below that bitrate (or the closest one), within `maxBitrate`. So do a season recap's episode moments, within the recap's 720p.
- **Thumbnails:** hovering or dragging the seek bar shows the frame at that point, from the stream's `thumbnails/thumbnail.vtt` (WebVTT sprites with `#xywh`). A stream without one shows no preview, and no error. `features.thumbnails: false` in the config turns them off.

## Ads

With `features.ads` on and an `ads.adTagUrl` in the player config, the player plays the tag through Google IMA.

- **Where:** at the stream's ad break markers (SCTE-35): a marker at the start is a pre-roll, the others are mid-rolls, each played once, none when passed by seeking. Streams without markers follow the tag (a VAST pre-roll, or a VMAP schedule).
- **Who:** for a storefront viewer (`storefrontId` and `drmAuthorizationKey`), the playback session says whether their plan includes ads; with a plan without ads, no ad request is made. Its targeting values (`plan`, `access`) go into the tag's `cust_params`.
- **Countdown:** "Ad in 5" … "Ad in 1" before each mid-roll, in English, German, French or Dutch. `features.adCountdown: false` turns it off; `ads.countdownSeconds` (1–30, default 5) sets its length.
- Ads don't play while casting or on AirPlay, and a tag that fails or returns no ad plays the content without an error.

## Chromecast

With `features.chromecast` on, Chrome and Edge show a Cast button. Casting plays the film on the TV through the
receiver app in `cast.receiverAppId`. Without an id it uses the EYZFlow receiver (`A534F914`,
`https://stream.eyzflow.com/cast/index.html`), which adds the DRM `access-token` to the licence request, so protected
films and clear trailers both play. The
TV starts where the viewer is, with the subtitle and audio language on in the browser. While casting, the controls,
Subtitles/CC and Audio drive the TV; stopping casting resumes in the browser at the TV's position, with the subtitle
(or none) and audio language last on on the TV, whether picked in the browser or on the TV's own menu. Watch time on the
TV is not counted in analytics or royalty usage. Pass `title` and `poster` (an image URL) so the TV, Google Home and the
phone's media controls name the film.

## Skip intro, recap and credits

The intro, recap, opening and closing credits marked on a stream in the dashboard (Stream → Signals) come in the stream's manifest. While playback is in one, the player shows "Skip intro", "Skip recap" or "Skip credits" over the video; it seeks to the signal's end. The button takes the config's theme (bar colour, text colour, accent on hover, radius), and its text is in English, German, French or Dutch.

- `features.skipButtons: false` hides the button. The signal is still reported to `onSignal`.
- `skipButtonTypes` picks the types with a button: `{ intro, recap, openingCredits, closingCredits }`, by default all but `closingCredits` (skipping the closing credits only ends the film; the end screen belongs there). Missing types keep the default.
- `onSignal` gets `{ id, type, start, end, label }` when playback enters a signal (`type` is `intro`, `recap`, `opening_credits` or `closing_credits`), and `null` when it leaves. The highlight is never reported here: see [Highlight only](#highlight-only).

## Highlight only

The highlight is the most catchy part of a stream, marked in the dashboard (Stream → Signals) and carried in the
stream's manifest like the intro and credits. `playback="highlight"` plays only that part, e.g. as a preview in a hero
banner or on hover:

```tsx
<EYZFlowPlayer streamId={id} playerKey={key} playback="highlight" autoPlay onHighlightEnd={() => showFullFilmButton()} />
```

- It starts at the highlight's start, and the seek bar covers only the highlight (0:00 to its length).
- At the highlight's end playback pauses and `onHighlightEnd` fires; Play starts it again. With the config's
  `features.loop`, it starts the highlight again instead.
- It starts muted; the viewer can turn the sound on. `highlightMuted={false}` starts with sound (browsers still start
  muted before the viewer has touched the page).
- No ads, skip buttons, recap, end screen or Chromecast, and no watch progress or watched seconds are saved.
- `onTimeUpdate`, `onSeeked` and `onPause` report positions in the film, not on the highlight's seek bar.
- The stream plays under the same access and DRM as the full film.
- A stream without a highlight plays like any other: from `startTime`, with sound, ads and saved progress.
- Safari plays protected streams through its own HLS playback, which doesn't report signals: there the full stream
  plays, as for a stream without a highlight.
- Changing `playback` on a mounted player reloads the stream from `startTime`.

## Long pauses

A DRM licence lasts a few hours (3 by default), also while the film is paused. When it runs out, the player loads the
stream again where it was and asks for a new licence: at once while the film plays, or when the viewer plays or seeks a
paused one. Audio, subtitles, speed and volume stay, no pre-roll plays again, and the app gets no event. Pass
`getAuthorization`, so the new licence is asked with a token that is still valid:

```tsx
<EYZFlowPlayer
  drmAuthorizationKey={`Bearer ${accessToken}`}
  getAuthorization={async () => `Bearer ${await currentAccessToken()}`}
/>
```

When the viewer's access has ended (a rental that ran out), `onError` gets "Your access to this video has ended."; any
other failed renewal gives the usual error, worth a retry. After a renewal, a VMAP tag's own mid-rolls no longer play;
ad breaks marked on the stream do. Safari's FairPlay doesn't report that a licence ran out, so this doesn't cover it
yet.

## Royalties

Licensor royalties are counted from the seconds viewers watch. Give the player the viewer's authorization, the
storefront and the offer, and it reports them itself:

```tsx
<EYZFlowPlayer
  streamId={stream.id}
  drmAuthorizationKey={`Bearer ${accessToken}`}
  storefrontId={storefrontId}
  offerId={stream.offer_id}
/>
```

It sends `POST /v1/content/storefront/{storefrontId}/playback-events` every 30 s while the film plays, at once on a
pause, at the end and when the page is hidden, and a last time when playback stops or the page closes. Only time spent
playing the film counts: not ads, pauses, seeks or stalls. Each report carries the seconds since the previous one (at
most 120) and one session id per playback; seconds a report could not deliver go with the next one. With
`drm.parameters.catalogue_id` in the config, it is sent as well.

Leave `offerId` out for trailers. A film the end screen picks reports nothing, since its offer is not known. An app
that reports these events itself should stop doing so once it passes `offerId`, or the seconds are counted twice.

## Episodes

On an episode, the player lets the viewer move through the series, as streaming services do:

- **Next episode:** a button in the control bar (beside the Recap and subtitles buttons). Pointing at it shows the next
  episode: "S1 E4", its title, picture and a line of its story. Shift+N plays it, Shift+P the one before.
- **Episodes:** a button that opens a panel over the right of the player while the film plays on: the seasons as tabs,
  each episode with its picture, number, length, the viewer's progress and its story, the one playing marked. Esc, the
  close button or a click beside it closes it.
- **Up next:** at the closing credits, the end screen offers the next episode with its countdown when the app passes no
  `endScreen.nextUp` (the end screen's other settings apply). The last episode has none.
- **Where the episodes come from:** with `catalogueId` (the episode) and `storefrontId`, the player reads the episode's
  series from the content API (`catalogues/:id`), then all its episodes (`catalogues/:series/hierarchy?content_type=3`):
  each one's full film, picture, text in `preferredSubtitleLanguage` / `preferredAudioLanguage`, length, and with the
  viewer's token (`drmAuthorizationKey`) their watch progress. Or pass `episodes` yourself:
  `{ catalogueId, streamId, offerId?, season, episode, title, description?, image?, duration? (seconds), progressSeconds?, completed?, seasonRecaps?, data? }`.
  `episodes={false}` turns it all off. A film, or a player without `catalogueId`, shows nothing.
- **Switching:** the picked episode plays in place, from the viewer's saved position (from the start when finished),
  as if the app had passed its `streamId`, `catalogueId` and `offerId`: watch progress and royalties go to it, its own
  recap and its season recap ("Previously") are offered. `onEpisodeChange(episode, { source, preventDefault })` hears
  it first (`source`: `next`, `previous`, `panel`, `upNext`): update your URL there, or call `preventDefault()` and
  handle it yourself (e.g. an episode the viewer still has to buy). When you then pass another `streamId`, yours wins.
- Texts in English, German, French and Dutch.

## End screen

Pass the films and the player does the rest: at the closing credits "Up next" shows over the video, which plays on full size behind it, counts down and plays the next stream at 0, and a row of films can be picked. A picked film plays in place.

```tsx
<EYZFlowPlayer
  streamId={episode.streamId}
  endScreen={{
    nextUp: { streamId: next.streamId, title: next.title, poster: next.poster, badge: "S1 E2" },
    items: similar.map((f) => ({ streamId: f.streamId, title: f.title, poster: f.poster, duration: f.seconds })),
    onSelect: (item, { autoplay, preventDefault }) => {
      router.replace(`/watch/${item.streamId}`); // keep the app in step; or preventDefault() and handle it yourself
    },
  }}
/>
```

- **Items:** `{ streamId, title, poster?, description?, duration? (seconds), badge?, data? }`. `nextUp` is one item, optionally with its own `autoplaySeconds`.
- **When:** from the closing credits signal. A stream without one gets it `secondsBeforeEnd` seconds before the end (default 20; 0: only when the film ends), as at the credits. `showAt: "end"`: only when the film ends. The last second of the film counts as the end.
- **Up next:** "Next in 10" … "Next in 1", then it plays; Cancel stops the countdown. It counts only while the credits play (or after the end).
- **Picking:** plays the item in place and calls `onSelect(item, { autoplay, preventDefault })`. With `preventDefault()` the player leaves it to you. When you then change `streamId`, your value wins.
- **Back:** "Back to credits", a click on the small video, or Esc, until the film ends.
- **Customize:** it takes the player config's theme. Every part has an `eyz-end-screen…` class (`__next`, `__play`, `__cancel`, `__row`, `__heading`, `__items`, `__card`, `__card-poster`, `__card-title`, `__badge`, …), `className` adds your own, `title` renames the row, and `renderItem(item, { select })` draws a card your way. For a layout of your own, use `renderOverlay`, which wins when it returns something.
- **Remote config:** `features.endScreen: false` turns it off; `endScreen.autoplaySeconds` (0–30, 0 = no countdown, default 10), `endScreen.showAt` (`credits` or `end`), `endScreen.shrinkVideo` (shrinks the video into the top-right corner, default off) and `endScreen.secondsBeforeEnd` (0–120, default 20) tune it. The prop's values win.
- Texts in English, German, French and Dutch. Nothing shows during an ad. Try it on the dev page with `?endScreenDemo=1`.

## Recap

A recap catches the viewer up on the film so far: a slideshow of stills, each with a title and a few lines, made in
the dashboard (Stream → AI Recaps). The player finds it by itself at `{streamId}/recaps/index.json` on the stream CDN and
offers it with a Recap icon in the control bar, beside the other icon buttons. Right after a resume, or at the start
of an episode, a Recap button also shows over the video for a short while, shaped like the Skip intro button.

- **When:** a recap is offered only when it helps, and never spoils:

  | Moment | Control bar icon | Button over the video |
  | --- | --- | --- |
  | Film not started, or less than 5 minutes in | No | No |
  | 5 minutes in, with at least 2 slides up to there | Yes | No |
  | Resuming there (`startTime`), first 20 seconds | Yes | Yes ("Recap") |
  | Resuming 3 or more days after `lastWatchedAt`, first 20 seconds | Yes | Yes, prominently ("Catch up") |
  | Start of an episode with a `seasonRecap` (first 5 minutes) | Yes ("Previously") | First 20 seconds, prominently |
  | Film finished (the end, the end screen) | No | No |
  | No recap for the stream, during an ad, while casting | No | No |
  | A skip button showing | Yes | No |

  The icon shows and hides with the control bar.
  It shows only the slides about what the viewer has already seen.
- **Length:** at most 12 slides. With more up to the viewer's position, every slide from the last 15 minutes stays and
  the rest are the earlier slides that matter most (`&p=`, below), in film order.
- **Showing it:** it pauses the film and plays the slides over it on their own clock. ← / → step, Space pauses, Esc,
  the close button and "Continue watching" go back to the film, which plays on. The slides don't move with
  `prefers-reduced-motion`.
- **Video:** `recapVideo` (or the config's `features.recapVideo`, off by default) plays each slide's moment of the film
  on its photo instead of the still: from the main stream, muted, starting at the slide's `#t`, for as long as the slide
  shows and never past the viewer's position. The still shows first and the video fades in once a frame of it plays,
  so a slow seek never shows a spinner. Quality is capped at 720p while the recap plays, and the first seconds of the
  next slide's moment are fetched ahead into the browser cache, so its seek is served from there (this needs the stream
  CDN to send a long `Cache-Control` on segments).
  - **Sound:** muted unless `recapSound` (or the config's `features.recapSound`) says otherwise. When on, the film plays
    at 30% volume under the text, fading in when a moment appears and out before it ends. A speaker button in the
    recap's header (and M) toggles it, and the viewer's own choice is remembered on the device and wins over the
    default. The moments play in `preferredAudioLanguage` when the stream has it, whatever the viewer switched to.
    Closing puts the film back where the viewer was, with its own volume and audio language. While the
  recap plays, nothing counts as watching: no watch progress, analytics, royalty seconds, signals or `onTimeUpdate`.
  Stills stay for a slide without its own `#t`, a stream with ads, and `prefers-reduced-motion`.
  - **Season recap:** a season recap's slide that names its episode (`#t=252.5&s=<stream id>`, written by the backend
    since EYF-542) plays that episode's moment, from a second, muted player that loads the episode's stream: its
    licence is asked with `drmAuthorizationKey`, at most 720p, with no playback session, analytics, watch progress or
    royalties. A slide whose episode does not play (no licence for this viewer, an error, no frame within 5 s) keeps
    its still and the recap goes on. Season recaps written before EYF-542 name no episode and show stills.
- **Language:** `preferredSubtitleLanguage`, then `preferredAudioLanguage` (pass the language the viewer picked in your
  app), then the browser's languages, else the first one listed. The recap's buttons and texts follow the recap's own
  language.
- **None:** a stream without a recap (a 404, or anything that can't be read) shows no button and logs nothing.
  `recap={false}` or the config's `features.recap: false` turn it off; `recap="https://…/recap.de.vtt"` reads that file.
- **Format:** WebVTT whose cue times are the slideshow's clock. Line 1 of a cue is the image path relative to the VTT,
  with `#t=<seconds>` for the film moment it is about (a slide without one goes with the slide before it) and optionally
  `&p=<1-3>` for how much it matters (3 = a turning point; missing counts as 1); line 2 the title; the rest the text. It is read on its own and never added to the video, so subtitles are not affected.

  ```
  WEBVTT

  NOTE
  eyzrecap: 1
  language: de
  title: Kein Sterbenswort

  1
  00:00:00.000 --> 00:00:07.000
  images/001.jpg#t=754&p=3
  Der Anruf
  Acht Jahre nach dem Mord erhält Alex eine E-Mail, die nur Margot geschrieben haben kann.
  ```

- **Customize:** every part has an `eyz-recap…` class (`__progress`, `__header`, `__stage`, `__image`, `__slide-title`,
  `__body`, `__nav`, `__continue`, …); colours come from the theme. Texts in English, German, French and Dutch. On the
  dev page, `?recap=<url of a VTT>` tries a file and `?recap=0` turns it off.

### A Recap button on your film page

Next to "Continue watching", `findRecapOffer` says whether the film's recap is worth offering before playback, by the
same rules as the player's button: from 5 minutes in with at least 2 slides up to there, prominently when last watched
3 or more days ago, never for a finished film or a stream without a recap. It fetches nothing under 5 minutes.

```tsx
import { findRecapOffer } from "eyzflow-player";

const offer = await findRecapOffer({
  streamId,
  position: progress.progress_seconds,
  completed: progress.completed,
  lastWatchedAt: progress.last_watched_at,
  preferredSubtitleLanguage: locale, // the same languages the player gets
});
// null: no button. { prominent, slides, language, title }: show "Recap" ("Catch up" when prominent).
```

The button opens your player page with `openRecapOnStart`: the player starts at `startTime` with the recap open,
showing the same slides, and closing it plays on. It opens once per stream and only in the first seconds of playback,
so a recap that can't be found just lets the film play. Clear the flag when `onRecapOpen` fires, so a remount (a retry,
another version) doesn't open it again. On the dev page, `?openRecap=1` tries it.

## Overlay at the credits

`renderOverlay` draws your own UI inside the player while playback is in a signal or after the film ended: similar films, a "Next episode" card, an end screen. The player calls it with the moment and controls, and shows what it returns; return `null` to show nothing.

```tsx
<EYZFlowPlayer
  streamId={id}
  renderOverlay={({ signal, ended, controls }) =>
    signal?.type === "closing_credits" || ended ? (
      <SimilarFilms films={similar} onPick={openFilm} onClose={controls.dismiss} />
    ) : null
  }
/>
```

- It is drawn inside the player's element, so it stays in fullscreen: over the video and subtitles, under the control bar, which stays usable. Position your content in the player's box (the layer takes no clicks; your content does).
- `controls` has `skip()`, `seek(seconds)`, `play()`, `pause()` and `dismiss()`. `dismiss()` hides it until playback enters another signal or the film ends.
- While it shows, the skip button hides. Nothing shows during an ad.
- Choosing the films is up to your app. Try it on the dev page with `?overlayDemo=1`.

## Watch progress

With `catalogueId`, the player saves where the viewer is, for "Continue watching" and resuming. With the viewer's
authorization and the storefront it saves to the EYZFlow watch history itself, with no code in the app:

```tsx
<EYZFlowPlayer
  streamId={stream.id}
  drmAuthorizationKey={`Bearer ${accessToken}`}
  storefrontId={storefrontId}
  offerId={stream.offer_id}
  catalogueId={stream.catalogue_id}
  startTime={progress?.progress_seconds}   // the resume point
/>
```

It sends `PUT /v1/content/storefront/{storefrontId}/watch-history` at most every 10 s while the film plays, at once on
a pause or a seek, when the page is hidden and when playback stops or the page closes, and with `completed: true` at
the end. From 95 % on the film counts as watched; the player config's `watchProgress.completedPercent` (50–100)
changes that, and 100 means only the end itself. While casting, the TV's position is saved. Ads save
nothing, and nothing is saved before playback reaches `startTime`, so a saved position is never overwritten with 0.
A failed save is logged and never stops playback. Leave `catalogueId` out for trailers; a film the end screen picks is
not saved.

To save somewhere else, for example your own backend, pass a `watchProgressStore`. The player then decides when to save
and calls it instead of the EYZFlow API, as the iOS and Flutter players do with theirs:

```tsx
import type { WatchProgressStore } from "eyzflow-player";

const myWatchHistory: WatchProgressStore = {
  async save({ catalogueId, progressSeconds, completed }, { final }) {
    // `final` is the last save of a closing page: send it with `keepalive`.
    await fetch(`/api/progress/${catalogueId}`, {
      method: "PUT",
      body: JSON.stringify({ progressSeconds, completed }),
      keepalive: final,
    });
  },
};

<EYZFlowPlayer streamId={stream.id} catalogueId={stream.catalogue_id} watchProgressStore={myWatchHistory} />
```

`watchProgressStore={null}` saves nothing. An app that saves watch progress itself should stop once it passes
`catalogueId`, or each position is written twice.

## Endpoints

The player talks to the public EYZFlow endpoints by default. With Vite, they can be pointed elsewhere at build time:

| Variable | Default |
| --- | --- |
| `VITE_DRM_API_ORIGIN` | `https://api.eyzflow.com` |
| `VITE_CONFIG_API_ORIGIN` | `https://api.eyzflow.com` |
| `VITE_STREAM_CDN_ORIGIN` | `https://stream.eyzflow.com` |

## Embed page

The repository also contains a standalone player page, used for iframe embeds:

```bash
npm install
npm run dev
```

Then open `http://localhost:5173/?streamId=<id>&configId=<id>&drmKey=<key>`. Add `autoPlay=false` to start paused. `npm run build` writes the page to `dist-app/`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the embed page with hot reload. |
| `npm run build` | Type-check and build the embed page into `dist-app/`. |
| `npm run build:lib` | Build the library into `dist/`. |
| `npm run lint` | Run ESLint. |
