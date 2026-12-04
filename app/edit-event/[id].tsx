import { useLocalSearchParams } from 'expo-router';
import { EditPostScreen } from '@/src/features/events/EditPostScreen';

export default function EditEventRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditPostScreen eventId={String(id ?? '')} />;
}
