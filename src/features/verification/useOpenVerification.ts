import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { billingApi } from '@/src/api/billing';

/**
 * Where "Start verification" goes: members who haven't bought Verified are
 * sent to Plans & billing with that card highlighted; everyone else goes to
 * the verification screen (also when the plan can't be loaded).
 */
export function useOpenVerification() {
  const { data } = useQuery({ queryKey: ['billing-me'], queryFn: billingApi.me, staleTime: 60_000 });
  return (mode: 'push' | 'replace' = 'push') =>
    router[mode](data && !data.verified.active ? '/premium?highlight=VERIFIED&for=verify' : '/verification');
}
