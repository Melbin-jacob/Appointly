import { BRAND } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { Linking, Share, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

/**
 * The invite link (web `InviteLink`): shown as text, sent through the system share sheet (Messages, WhatsApp,
 * copy…) or the owner's own email app. The server has already emailed it.
 */
export function InviteLink({ link, name, email }: { link: string; name: string; email: string }) {
  const t = useCopy();
  const theme = useTheme();
  const { name: business } = useActiveBusiness();
  const values = { name, business, product: BRAND.name, link };
  const subject = format(t.email.staffInviteSubject, values);
  const body = format(t.email.staffInviteBody, values);
  return (
    <View style={{ gap: 8 }}>
      <Text selectable style={{ color: theme.colors.ink, backgroundColor: theme.colors.paper, padding: 8 }}>
        {link}
      </Text>
      <Button
        label={t.staff.inviteModal.shareLink}
        variant="ghost"
        onPress={() => void Share.share({ message: body })}
      />
      <Button
        label={t.staff.inviteModal.openEmail}
        variant="ghost"
        onPress={() =>
          void Linking.openURL(
            `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
          )
        }
      />
    </View>
  );
}
