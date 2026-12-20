import { getRenewalWorkspace } from '@/app/actions/operations-center';
import RenewalsClient from './renewals-client';

export default async function RenewalsPage() {
  const result = await getRenewalWorkspace();
  const initialItems = result.subscriptions.map((item) => ({
    id: item.id,
    orderNo: item.orderNo,
    endDate: item.endDate.toISOString(),
    sellingPrice: Number(item.sellingPrice),
    renewalStatus: item.renewalStatus,
    customer: {
      id: item.customer.id,
      name: item.customer.name,
      phone: item.customer.phone,
      tgUsername: item.customer.tgUsername,
    },
    service: { name: item.service.name },
    servicePlan: item.servicePlan ? { name: item.servicePlan.name } : null,
  }));

  return (
    <RenewalsClient
      initialItems={initialItems}
      currency={result.currency}
      todayIso={result.today}
    />
  );
}
