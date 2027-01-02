import PeopleIcon from '@mui/icons-material/People';
import { Avatar, Dialog, DialogContent, DialogTitle, List, ListItem, ListItemAvatar, ListItemText } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';

interface Friend {
  user_id: string;
  full_name?: string | null;
  profile_photo?: string | null;
}

interface Props {
  open: boolean;
  friends: Friend[];
  onClose: () => void;
}

/** The friends who are in this club, by name. */
export default function ClubFriendsDialog({ open, friends, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Dialog data-testid="club-friends-dialog" open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <PeopleIcon />
        {t('mweb.clubDetails.friendsTitle')}
      </DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <List dense>
          {friends.map((friend) => (
            <ListItem key={friend.user_id} data-testid={`club-friend-${friend.user_id}`}>
              <ListItemAvatar>
                <Avatar alt="" src={friend.profile_photo || undefined}>
                  {friend.full_name?.[0]}
                </Avatar>
              </ListItemAvatar>
              <ListItemText primary={friend.full_name} />
            </ListItem>
          ))}
        </List>
      </DialogContent>
    </Dialog>
  );
}
