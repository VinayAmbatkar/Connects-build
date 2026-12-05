import { useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appAlert } from '@/src/components/AppDialog';
import { Button } from '@/src/components/Button';
import { EmptyState } from '@/src/components/EmptyState';
import { showImages } from '@/src/components/ImageViewer';
import { ListSkeleton } from '@/src/components/Skeleton';
import { TextField } from '@/src/components/TextField';
import { supportApi, type SupportImage } from '@/src/api/support';
import { alertApiError } from '@/src/features/billing/featureLocked';
import { colors, radius, spacing, typography } from '@/src/theme/tokens';
import type { SupportCase } from '@/src/types/api';

const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const TYPES = [
  { value: 'BUG', label: 'Bug' },
  { value: 'QUESTION', label: 'Question' },
  { value: 'ENHANCEMENT', label: 'Suggestion' },
] as const;

const STATUS: Record<string, { label: string; color: string }> = {
  OPEN: { label: 'Open', color: colors.warning },
  IN_PROGRESS: { label: 'In progress', color: colors.primary },
  RESOLVED: { label: 'Resolved', color: colors.success },
};

function formatDate(value?: string | null) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
}

export default function SupportScreen() {
  const [type, setType] = useState<string>('BUG');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<SupportImage[]>([]);
  const queryClient = useQueryClient();

  const listQuery = useQuery({
    queryKey: ['support-cases'],
    queryFn: supportApi.listCases,
    // The team changes the status from their side: look again on each visit.
    refetchOnMount: 'always',
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const created = await supportApi.createCase({
        type,
        subject: subject.trim(),
        description: description.trim(),
      });
      if (!images.length) return { imagesFailed: false };
      // The report is already saved: a failed screenshot mustn't make the
      // user submit it a second time.
      try {
        await supportApi.uploadImages(created.id, images);
        return { imagesFailed: false };
      } catch {
        return { imagesFailed: true };
      }
    },
    onSuccess: ({ imagesFailed }) => {
      setSubject('');
      setDescription('');
      setImages([]);
      void queryClient.invalidateQueries({ queryKey: ['support-cases'] });
      appAlert(
        'Submitted',
        imagesFailed
          ? 'Your report was sent, but the images could not be uploaded.'
          : "Your report was sent. You'll be notified when its status changes.",
      );
    },
    onError: (error) => alertApiError(error),
  });

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_IMAGES - images.length,
      quality: 0.7,
    });
    if (result.canceled) return;
    const added: SupportImage[] = [];
    let skipped = false;
    result.assets.forEach((asset, i) => {
      const mime = (asset.mimeType ?? 'image/jpeg').toLowerCase().replace('image/jpg', 'image/jpeg');
      if (!ALLOWED_TYPES.has(mime) || (asset.fileSize ?? 0) > MAX_IMAGE_BYTES) {
        skipped = true;
        return;
      }
      added.push({
        uri: asset.uri,
        name: asset.fileName ?? `screenshot-${Date.now()}-${i}.${mime.split('/')[1]}`,
        type: mime,
      });
    });
    setImages((current) => [...current, ...added].slice(0, MAX_IMAGES));
    if (skipped) appAlert('Some images were skipped', 'Use JPEG, PNG or WebP images up to 5 MB.');
  };

  if (listQuery.isLoading) return <ListSkeleton />;
  const data = listQuery.data ?? [];

  const form = (
    <View style={styles.form}>
      <Text style={styles.heading}>Report a problem</Text>
      <View style={styles.row}>
        {TYPES.map((t) => {
          const active = type === t.value;
          return (
            <Pressable
              key={t.value}
              onPress={() => setType(t.value)}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextField label="Subject" value={subject} onChangeText={setSubject} />
      <TextField
        label="Description"
        value={description}
        onChangeText={setDescription}
        multiline
        style={{ minHeight: 90, textAlignVertical: 'top' }}
      />
      <View style={styles.row}>
        {images.map((image) => (
          <View key={image.uri}>
            <Image source={{ uri: image.uri }} style={styles.thumb} />
            <Pressable
              style={styles.remove}
              onPress={() => setImages((current) => current.filter((x) => x.uri !== image.uri))}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Remove image"
            >
              <Ionicons name="close" size={14} color={colors.white} />
            </Pressable>
          </View>
        ))}
        {images.length < MAX_IMAGES ? (
          <Pressable
            style={[styles.thumb, styles.add]}
            onPress={() => void pickImages()}
            accessibilityRole="button"
            accessibilityLabel="Add image"
          >
            <Ionicons name="image-outline" size={20} color={colors.primary} />
            <Text style={styles.addText}>Add image</Text>
          </Pressable>
        ) : null}
      </View>
      <Button
        title="Submit"
        loading={createMutation.isPending}
        onPress={() => {
          if (!subject.trim() || !description.trim()) {
            appAlert('Missing info', 'Subject and description are required.');
            return;
          }
          createMutation.mutate();
        }}
      />
      <Text style={[styles.heading, styles.listHeading]}>Your reports</Text>
    </View>
  );

  return (
    <FlatList
      style={styles.screen}
      data={data}
      keyExtractor={(item, index) => String(item.id ?? index)}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      // An element, not a component, so typing doesn't remount the form.
      ListHeaderComponent={form}
      refreshControl={
        <RefreshControl refreshing={listQuery.isRefetching} onRefresh={() => void listQuery.refetch()} />
      }
      ListEmptyComponent={
        listQuery.isError ? (
          <EmptyState title="Couldn't load your reports" message="Pull down to try again." />
        ) : (
          <EmptyState title="No reports yet" message="Your reports and their status will appear here." />
        )
      }
      renderItem={({ item }) => <CaseCard item={item} />}
    />
  );
}

function CaseCard({ item }: { item: SupportCase }) {
  const status = STATUS[item.status ?? ''] ?? STATUS.OPEN;
  const raised = formatDate(item.createdAt);
  const expected = item.status === 'RESOLVED' ? '' : formatDate(item.devEta);
  const images = item.imageUrls ?? [];
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.title}>{item.subject}</Text>
        <View style={[styles.badge, { backgroundColor: status.color }]}>
          <Text style={styles.badgeText}>{status.label}</Text>
        </View>
      </View>
      <Text style={styles.meta}>{[item.caseNumber, raised].filter(Boolean).join(' · ')}</Text>
      {item.description ? <Text style={styles.meta}>{item.description}</Text> : null}
      {expected ? <Text style={styles.meta}>Expected fix: {expected}</Text> : null}
      {images.length ? (
        <View style={styles.row}>
          {images.map((url, i) => (
            <Pressable key={url} onPress={() => showImages(images, i)} accessibilityLabel="Open image">
              <Image source={{ uri: url }} style={styles.thumb} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.md },
  form: { gap: spacing.sm, marginBottom: spacing.sm },
  heading: { fontFamily: typography.fontFamily.semibold, color: colors.text },
  listHeading: { marginTop: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
  },
  chipActive: { backgroundColor: colors.primary },
  chipText: { fontFamily: typography.fontFamily.medium, color: colors.textSecondary },
  chipTextActive: { color: colors.white },
  thumb: { width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  add: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  addText: { fontFamily: typography.fontFamily.regular, fontSize: 11, color: colors.textSecondary },
  remove: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.danger,
  },
  card: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  title: { flex: 1, fontFamily: typography.fontFamily.semibold, color: colors.text },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full },
  badgeText: { fontFamily: typography.fontFamily.semibold, fontSize: 11, color: colors.white },
  meta: { fontFamily: typography.fontFamily.regular, color: colors.textSecondary },
});
