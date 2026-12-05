import { apiClient } from '@/src/api/client';
import type { SupportCase } from '@/src/types/api';
import { appendNativeFile } from '@/src/utils/nativeFormData';

export type SupportImage = { uri: string; name: string; type: string };

export const supportApi = {
  // The server answers { cases, pagination }, newest first.
  listCases: () =>
    apiClient
      .get<{ cases?: SupportCase[] }>('/support/cases')
      .then((r) => r.data.cases ?? []),
  createCase: (payload: {
    type: string;
    subject: string;
    description: string;
  }) => apiClient.post<SupportCase>('/support/cases', payload).then((r) => r.data),
  uploadImages: (caseId: string | number, images: SupportImage[]) => {
    const form = new FormData();
    images.forEach((image) => appendNativeFile(form, 'file', image));
    return apiClient
      .post<SupportCase>(`/support/cases/${caseId}/images`, form, { timeout: 60000 })
      .then((r) => r.data);
  },
};
