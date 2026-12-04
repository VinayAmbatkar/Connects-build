import { computeStepLocks } from '@/src/features/profile/profileLocks';

const saved = {
  role: 'CONSULTANTS',
  employmentType: 'BUSINESS_OWNER',
  fullName: 'A B',
  email: 'a@b.com',
  phoneNumber: '9876543210',
  company: 'Acme',
  firmLocationIds: ['pune'],
};

describe('step locks when changing how you work', () => {
  it('keeps Role & Expertise open while Employee is picked but not saved', () => {
    const locks = computeStepLocks({
      saved,
      live: { ...saved, employmentType: 'EMPLOYEE' },
      verificationComplete: false,
    });
    expect(locks.roleStepLocked).toBe(false);
  });

  it('locks it when the saved Employee profile has no work email', () => {
    const employee = { ...saved, employmentType: 'EMPLOYEE' };
    const locks = computeStepLocks({ saved: employee, live: employee, verificationComplete: false });
    expect(locks.roleStepLocked).toBe(true);
  });
});
