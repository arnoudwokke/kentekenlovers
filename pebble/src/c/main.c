// Kentekenspotter voor Pebble: luistert meteen, vraagt de telefoon of het kenteken al gespot is,
// en laat de uitkomst groot zien. Select = opnieuw inspreken.
#include <pebble.h>

enum { ST_INFO = 0, ST_HAS = 1, ST_NEW = 2, ST_OUT = 3, ST_ERR = 4, ST_BUSY = 5 };

static Window *s_win;
static TextLayer *s_big, *s_sub, *s_hint;
static DictationSession *s_dict;
static char s_bigtxt[40], s_subtxt[200], s_query[100];
static bool s_js_ready = false, s_pending = false;

static void show(const char *big, const char *sub, int status) {
  strncpy(s_bigtxt, big, sizeof(s_bigtxt) - 1); s_bigtxt[sizeof(s_bigtxt) - 1] = 0;
  strncpy(s_subtxt, sub, sizeof(s_subtxt) - 1); s_subtxt[sizeof(s_subtxt) - 1] = 0;
  text_layer_set_text(s_big, s_bigtxt);
  text_layer_set_text(s_sub, s_subtxt);
  GColor bg = GColorWhite, fg = GColorBlack;
#ifdef PBL_COLOR
  switch (status) {
    case ST_HAS: bg = GColorIslamicGreen; fg = GColorWhite; break;
    case ST_NEW: bg = GColorChromeYellow; fg = GColorBlack; break;
    case ST_OUT: bg = GColorLightGray; break;
    case ST_ERR: bg = GColorRed; fg = GColorWhite; break;
    case ST_BUSY: bg = GColorDukeBlue; fg = GColorWhite; break;
    default: break;
  }
#else
  if (status == ST_NEW || status == ST_BUSY) { bg = GColorBlack; fg = GColorWhite; }
#endif
  window_set_background_color(s_win, bg);
  text_layer_set_text_color(s_big, fg);
  text_layer_set_text_color(s_sub, fg);
  text_layer_set_text_color(s_hint, fg);
}

static void send_query(void) {
  DictionaryIterator *it;
  if (app_message_outbox_begin(&it) != APP_MSG_OK) { s_pending = true; return; }
  dict_write_cstring(it, MESSAGE_KEY_Query, s_query);
  if (app_message_outbox_send() != APP_MSG_OK) s_pending = true; else s_pending = false;
}

static void dict_cb(DictationSession *session, DictationSessionStatus status, char *text, void *ctx) {
  if (status != DictationSessionStatusSuccess) {
    show("Niets", "Niets verstaan.\nDruk op de middelste knop om het opnieuw te proberen.", ST_INFO);
    return;
  }
  strncpy(s_query, text, sizeof(s_query) - 1); s_query[sizeof(s_query) - 1] = 0;
  static char sub[120];
  snprintf(sub, sizeof(sub), "Gehoord: \"%s\"", s_query);
  show("...", sub, ST_BUSY);
  if (s_js_ready) send_query(); else s_pending = true;
}

static void listen(void) {
  if (!s_dict) {
    show("Geen mic", "Deze Pebble heeft geen microfoon voor spraak.", ST_ERR);
    return;
  }
  dictation_session_start(s_dict);
}

static void inbox_cb(DictionaryIterator *it, void *ctx) {
  Tuple *ready = dict_find(it, MESSAGE_KEY_Ready);
  if (ready) { s_js_ready = true; if (s_pending) send_query(); }
  Tuple *big = dict_find(it, MESSAGE_KEY_Big);
  if (!big) return;
  Tuple *sub = dict_find(it, MESSAGE_KEY_Sub);
  Tuple *st = dict_find(it, MESSAGE_KEY_Status);
  int status = st ? (int)st->value->int32 : ST_INFO;
  show(big->value->cstring, sub ? sub->value->cstring : "", status);
  if (status == ST_NEW) {
    static const uint32_t seg[] = { 400, 150, 400, 150, 400 };
    VibePattern p = { .durations = seg, .num_segments = ARRAY_LENGTH(seg) };
    vibes_enqueue_custom_pattern(p);
  } else if (status == ST_HAS) {
    vibes_short_pulse();
  } else if (status == ST_ERR) {
    vibes_double_pulse();
  }
}

static void outbox_failed_cb(DictionaryIterator *it, AppMessageResult reason, void *ctx) {
  show("Geen telefoon", "De telefoon reageert niet. Staat Bluetooth aan? Druk op de middelste knop om het opnieuw te proberen.", ST_ERR);
}

static void select_click(ClickRecognizerRef r, void *ctx) { listen(); }
static void down_click(ClickRecognizerRef r, void *ctx) {
  strncpy(s_query, "__LIJST__", sizeof(s_query) - 1);
  show("...", "Lijstje ophalen", ST_BUSY);
  if (s_js_ready) send_query(); else s_pending = true;
}
static void down_long(ClickRecognizerRef r, void *ctx) {
  strncpy(s_query, "__LEEG__", sizeof(s_query) - 1);
  show("...", "Lijstje leegmaken", ST_BUSY);
  if (s_js_ready) send_query(); else s_pending = true;
}
static void click_config(void *ctx) {
  window_long_click_subscribe(BUTTON_ID_DOWN, 1500, down_long, NULL);
  window_single_click_subscribe(BUTTON_ID_SELECT, select_click);
  window_single_click_subscribe(BUTTON_ID_DOWN, down_click);
}

static void win_load(Window *w) {
  Layer *root = window_get_root_layer(w);
  GRect b = layer_get_bounds(root);
  int inset = PBL_IF_ROUND_ELSE(18, 4);
  int bigh = b.size.h >= 200 ? 52 : 44;
  int top = PBL_IF_ROUND_ELSE(30, 8);
  s_big = text_layer_create(GRect(inset, top, b.size.w - 2 * inset, bigh));
  text_layer_set_font(s_big, fonts_get_system_font(b.size.h >= 200 ? FONT_KEY_BITHAM_42_BOLD : FONT_KEY_BITHAM_30_BLACK));
  text_layer_set_text_alignment(s_big, GTextAlignmentCenter);
  text_layer_set_background_color(s_big, GColorClear);
  s_sub = text_layer_create(GRect(inset, top + bigh + 4, b.size.w - 2 * inset, b.size.h - top - bigh - 30));
  text_layer_set_font(s_sub, fonts_get_system_font(b.size.h >= 200 ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_18_BOLD));
  text_layer_set_text_alignment(s_sub, GTextAlignmentCenter);
  text_layer_set_overflow_mode(s_sub, GTextOverflowModeWordWrap);
  text_layer_set_background_color(s_sub, GColorClear);
  s_hint = text_layer_create(GRect(0, b.size.h - PBL_IF_ROUND_ELSE(34, 22), b.size.w, 20));
  text_layer_set_font(s_hint, fonts_get_system_font(FONT_KEY_GOTHIC_14));
  text_layer_set_text_alignment(s_hint, GTextAlignmentCenter);
  text_layer_set_background_color(s_hint, GColorClear);
  text_layer_set_text(s_hint, "Midden: inspreken  Onder: lijstje");
  layer_add_child(root, text_layer_get_layer(s_big));
  layer_add_child(root, text_layer_get_layer(s_sub));
  layer_add_child(root, text_layer_get_layer(s_hint));
  show("Spotter", "Zeg het kenteken, bijvoorbeeld \"dee dee\" of \"Dresden\".", ST_INFO);
}

static void win_unload(Window *w) {
  text_layer_destroy(s_big); text_layer_destroy(s_sub); text_layer_destroy(s_hint);
}

static void init(void) {
  s_win = window_create();
  window_set_click_config_provider(s_win, click_config);
  window_set_window_handlers(s_win, (WindowHandlers){ .load = win_load, .unload = win_unload });
  window_stack_push(s_win, true);
  app_message_register_inbox_received(inbox_cb);
  app_message_register_outbox_failed(outbox_failed_cb);
  app_message_open(512, 256);
  s_dict = dictation_session_create(sizeof(s_query), dict_cb, NULL);
  if (s_dict) dictation_session_enable_confirmation(s_dict, false);
  listen();
}

static void deinit(void) {
  if (s_dict) dictation_session_destroy(s_dict);
  window_destroy(s_win);
}

int main(void) { init(); app_event_loop(); deinit(); }
