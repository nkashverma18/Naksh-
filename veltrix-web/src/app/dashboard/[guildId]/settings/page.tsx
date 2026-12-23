import { SettingsPage } from '@/components/SettingsPage';

export const dynamic = 'force-dynamic';

export default function Page({ params }: { params: { guildId: string } }) {
  return <SettingsPage guildId={params.guildId} sectionId="server" title="Server Settings" />;
}
