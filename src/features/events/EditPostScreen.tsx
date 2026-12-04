import { useEffect, useState } from 'react';
import {
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomSheet } from '@/src/components/BottomSheet';
import { ErrorState } from '@/src/components/EmptyState';
import { appAlert } from '@/src/components/AppDialog';
import { getErrorMessage } from '@/src/api/client';
import { eventsApi } from '@/src/api/events';
import { patchEventEverywhere } from '@/src/features/events/feedCache';
import { appendNativeFile } from '@/src/utils/nativeFormData';
import { LOCATION_OPTIONS, getLocationLabel } from '@/src/constants/category';
import type { EventItem } from '@/src/types/api';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';

const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const ALLOWED_PHOTO = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

/**
 * Edit one of your own posts: title, text and location (saved with Save),
 * plus its photos and video, which change straight away -- remove (x)
 * deletes the file from the server's storage too, and added photos join
 * the ones already there (up to 4).
 */
export function EditPostScreen({ eventId }: { eventId: string }) {
  const queryClient = useQueryClient();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [loadError, setLoadError] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [location, setLocation] = useState('');
  const [locOpen, setLocOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  /** URL being removed, or 'photos' / 'video' while uploading. */
  const [mediaBusy, setMediaBusy] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    eventsApi
      .get(eventId)
      .then((e) => {
        if (cancelled) return;
        setEvent(e);
        setTitle(e.title ?? '');
        setBody(e.description ?? '');
        setLocation(e.location ?? '');
      })
      .catch((e) => !cancelled && setLoadError(getErrorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const photos = event?.photoUrls ?? [];
  // A single cover image (older posts) that isn't one of the photos.
  const cover = event?.imageUrl && !photos.includes(event.imageUrl) ? event.imageUrl : '';
  const images = cover ? [cover, ...photos] : photos;
  const video = event?.videoUrl ?? '';

  /** Re-read the post and push it into every cached list. */
  const syncFromServer = async () => {
    const fresh = await eventsApi.get(eventId);
    setEvent(fresh);
    patchEventEverywhere(queryClient, eventId, (e) => ({ ...e, ...fresh }));
    void queryClient.invalidateQueries({ queryKey: ['my-events'] });
  };

  const removeMedia = (url: string, kind: 'photo' | 'video') => {
    appAlert(kind === 'video' ? 'Remove video?' : 'Remove photo?', 'It will be deleted from this post.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setMediaBusy(url);
          try {
            await eventsApi.removeMedia(eventId, url);
            await syncFromServer();
          } catch (e) {
            appAlert("Couldn't remove", getErrorMessage(e));
          } finally {
            setMediaBusy(null);
          }
        },
      },
    ]);
  };

  const addPhotos = async () => {
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      appAlert('Photo limit', `A post can have up to ${MAX_PHOTOS} photos. Remove one first.`);
      return;
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      appAlert('Permission needed', 'Allow photo library access to attach images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: room,
      quality: 0.7,
    });
    if (result.canceled || !result.assets.length) return;

    const form = new FormData();
    let count = 0;
    for (const a of result.assets.slice(0, room)) {
      const raw = (a.mimeType ?? 'image/jpeg').toLowerCase();
      const mime = raw === 'image/jpg' ? 'image/jpeg' : raw;
      if (!ALLOWED_PHOTO.has(mime) || (a.fileSize != null && a.fileSize > MAX_PHOTO_BYTES)) continue;
      appendNativeFile(form, 'photos', { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: mime });
      count++;
    }
    if (!count) {
      appAlert('Photo not added', 'Use JPEG, PNG or WebP images up to 5MB.');
      return;
    }
    setMediaBusy('photos');
    try {
      await eventsApi.uploadPhotos(eventId, form, { append: true });
      await syncFromServer();
    } catch (e) {
      appAlert("Couldn't add photos", getErrorMessage(e));
    } finally {
      setMediaBusy(null);
    }
  };

  const pickVideo = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      appAlert('Permission needed', 'Allow media library access to attach a video.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 1,
      videoMaxDuration: 180,
    });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    const mime = (a.mimeType ?? 'video/mp4').toLowerCase();
    if (!ALLOWED_VIDEO.has(mime)) {
      appAlert('Video not added', 'Use MP4, WebM or MOV video.');
      return;
    }
    if (a.fileSize != null && a.fileSize > MAX_VIDEO_BYTES) {
      appAlert('Video not added', 'Video must be 50MB or smaller.');
      return;
    }
    const form = new FormData();
    appendNativeFile(form, 'video', { uri: a.uri, name: a.fileName ?? `video-${Date.now()}.mp4`, type: mime });
    setMediaBusy('video');
    try {
      // Replaces any current video; the server deletes the old file.
      await eventsApi.uploadVideo(eventId, form);
      await syncFromServer();
    } catch (e) {
      appAlert("Couldn't add video", getErrorMessage(e));
    } finally {
      setMediaBusy(null);
    }
  };

  const save = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      appAlert('Title required', 'Add a title before saving.');
      return;
    }
    setSaving(true);
    try {
      const updated = await eventsApi.update(eventId, {
        title: trimmed,
        description: body.trim(),
        location: location.trim(),
        eventDate: event?.eventDate ?? new Date().toISOString(),
      });
      patchEventEverywhere(queryClient, eventId, (e) => ({
        ...e,
        title: updated.title ?? trimmed,
        description: updated.description ?? body.trim(),
        location: updated.location ?? location.trim(),
      }));
      void queryClient.invalidateQueries({ queryKey: ['my-events'] });
      router.back();
    } catch (e) {
      appAlert("Couldn't save", getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ErrorState title="Post unavailable" message={loadError} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.headerBtn} accessibilityLabel="Cancel">
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Edit post</Text>
        <Pressable
          onPress={() => void save()}
          disabled={saving || !event}
          style={[styles.saveBtn, (saving || !event) && styles.saveBtnDisabled]}
          accessibilityRole="button"
        >
          {saving ? <ActivityIndicator color={colors.white} size="small" /> : <Text style={styles.saveText}>Save</Text>}
        </Pressable>
      </View>

      {!event ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Title</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Post title"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              maxLength={200}
            />

            <Text style={styles.label}>Description</Text>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="What do you want to share?"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.textarea]}
              multiline
              textAlignVertical="top"
            />

            <Text style={styles.label}>Location</Text>
            <Pressable style={styles.input} onPress={() => setLocOpen(true)}>
              <Text style={location ? styles.inputText : styles.placeholder}>
                {location ? getLocationLabel(location) || location : 'Add location'}
              </Text>
            </Pressable>

            <View style={styles.mediaHead}>
              <Text style={styles.label}>Photos</Text>
              <Text style={styles.mediaCount}>{photos.length}/{MAX_PHOTOS}</Text>
            </View>
            <View style={styles.grid}>
              {images.map((url) => (
                <View key={url} style={styles.tile}>
                  <Image source={{ uri: url }} style={styles.tileImg} />
                  <Pressable
                    style={styles.removeBtn}
                    onPress={() => removeMedia(url, 'photo')}
                    disabled={!!mediaBusy}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Remove photo"
                  >
                    {mediaBusy === url ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <Ionicons name="close" size={16} color={colors.white} />
                    )}
                  </Pressable>
                </View>
              ))}
              {photos.length < MAX_PHOTOS ? (
                <Pressable style={[styles.tile, styles.addTile]} onPress={() => void addPhotos()} disabled={!!mediaBusy}>
                  {mediaBusy === 'photos' ? (
                    <ActivityIndicator color={colors.primary} />
                  ) : (
                    <>
                      <Ionicons name="add" size={24} color={colors.primary} />
                      <Text style={styles.addText}>Add</Text>
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>

            <Text style={styles.label}>Video</Text>
            {video ? (
              <View style={styles.videoRow}>
                <Ionicons name="videocam" size={20} color={colors.primary} />
                <Text style={styles.videoText} numberOfLines={1}>
                  Video attached
                </Text>
                <Pressable onPress={() => void pickVideo()} disabled={!!mediaBusy} style={styles.videoAction}>
                  <Text style={styles.videoActionText}>Replace</Text>
                </Pressable>
                <Pressable
                  onPress={() => removeMedia(video, 'video')}
                  disabled={!!mediaBusy}
                  style={styles.videoAction}
                  accessibilityLabel="Remove video"
                >
                  {mediaBusy === video || mediaBusy === 'video' ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : (
                    <Text style={[styles.videoActionText, styles.danger]}>Remove</Text>
                  )}
                </Pressable>
              </View>
            ) : (
              <Pressable style={styles.videoAdd} onPress={() => void pickVideo()} disabled={!!mediaBusy}>
                {mediaBusy === 'video' ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <>
                    <Ionicons name="videocam-outline" size={20} color={colors.primary} />
                    <Text style={styles.addText}>Add a video</Text>
                  </>
                )}
              </Pressable>
            )}
            <Text style={styles.hint}>Photo and video changes are saved straight away.</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <BottomSheet visible={locOpen} title="Select location" onClose={() => setLocOpen(false)} tall>
        {location ? (
          <Pressable
            style={styles.optionRow}
            onPress={() => {
              setLocation('');
              setLocOpen(false);
            }}
          >
            <Text style={[styles.optionText, styles.danger]}>Clear location</Text>
          </Pressable>
        ) : null}
        {LOCATION_OPTIONS.map((opt) => (
          <Pressable
            key={opt.id}
            style={[styles.optionRow, opt.id === location && styles.optionRowActive]}
            onPress={() => {
              setLocation(opt.id);
              setLocOpen(false);
            }}
          >
            <Text style={styles.optionText}>{opt.label}</Text>
            {opt.id === location ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
          </Pressable>
        ))}
      </BottomSheet>
    </SafeAreaView>
  );
}

const TILE = 96;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    flex: 1,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.lg,
    color: colors.text,
  },
  saveBtn: {
    minWidth: 72,
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveText: { fontFamily: typography.fontFamily.semibold, fontSize: typography.size.sm, color: colors.white },
  content: { padding: spacing.md, paddingBottom: spacing.xl * 2 },
  label: {
    marginTop: spacing.md,
    marginBottom: 6,
    fontFamily: typography.fontFamily.semibold,
    fontSize: typography.size.sm,
    color: colors.text,
  },
  input: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    fontFamily: typography.fontFamily.regular,
    fontSize: 15,
    color: colors.text,
  },
  textarea: { minHeight: 120 },
  inputText: { fontFamily: typography.fontFamily.regular, fontSize: 15, color: colors.text },
  placeholder: { fontFamily: typography.fontFamily.regular, fontSize: 15, color: colors.textMuted },
  mediaHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  mediaCount: { fontFamily: typography.fontFamily.medium, fontSize: 12, color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  tileImg: { width: '100%', height: '100%' },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  addTile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  addText: { fontFamily: typography.fontFamily.semibold, fontSize: 13, color: colors.primary },
  videoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  videoText: { flex: 1, fontFamily: typography.fontFamily.medium, fontSize: 14, color: colors.text },
  videoAction: { paddingHorizontal: 6, paddingVertical: 4 },
  videoActionText: { fontFamily: typography.fontFamily.semibold, fontSize: 13, color: colors.primary },
  danger: { color: colors.danger },
  videoAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary,
  },
  hint: {
    marginTop: spacing.md,
    fontFamily: typography.fontFamily.regular,
    fontSize: 12,
    color: colors.textMuted,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  optionRowActive: { backgroundColor: colors.surface },
  optionText: { fontFamily: typography.fontFamily.medium, fontSize: 15, color: colors.text },
});
