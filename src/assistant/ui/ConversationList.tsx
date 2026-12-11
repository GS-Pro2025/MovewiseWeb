import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Paper,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import type { AssistantConversationSummary } from '../domain/AssistantModels';
import { deleteConversation } from '../data/AssistantRepository';
import { assistantErrorMessage, formatRelative } from './assistantUtils';
import { ConfirmDialog } from './AssistantDialogs';

interface Props {
  conversations: AssistantConversationSummary[];
  loading: boolean;
  error: string | null;
  activeId: string | undefined;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDeleted: (id: string) => void;
}

const ConversationList: React.FC<Props> = ({
  conversations,
  loading,
  error,
  activeId,
  onSelect,
  onNew,
  onDeleted,
}) => {
  const { t, i18n } = useTranslation();
  const [toDelete, setToDelete] = useState<AssistantConversationSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteConversation(toDelete.id);
      onDeleted(String(toDelete.id));
      setToDelete(null);
      setDeleteError(null);
    } catch (err) {
      setDeleteError(assistantErrorMessage(err, t));
      setToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', borderRadius: 3 }}>
      <Box p={1}>
        <Button
          fullWidth
          variant="contained"
          size="small"
          startIcon={<AddIcon />}
          onClick={onNew}
          sx={{ bgcolor: '#0B2863', textTransform: 'none', borderRadius: 2, boxShadow: 'none', '&:hover': { bgcolor: '#0a2252' } }}
        >
          {t('assistant.clear')}
        </Button>
      </Box>
      <Box flex={1} overflow="auto">
        {loading && (
          <Box display="flex" justifyContent="center" p={2}>
            <CircularProgress size={22} />
          </Box>
        )}
        {error && (
          <Alert severity="error" sx={{ m: 1 }}>
            {error}
          </Alert>
        )}
        {deleteError && (
          <Alert severity="error" sx={{ m: 1 }} onClose={() => setDeleteError(null)}>
            {deleteError}
          </Alert>
        )}
        {!loading && !error && conversations.length === 0 && (
          <Box p={2} color="text.secondary" fontSize={13}>
            {t('assistant.noConversations')}
          </Box>
        )}
        <List dense disablePadding sx={{ pb: 1 }}>
          {conversations.map((c) => (
            <ListItemButton
              key={c.id}
              selected={String(c.id) === activeId}
              onClick={() => onSelect(String(c.id))}
              sx={{
                pr: 1,
                mx: 0.75,
                my: 0.25,
                borderRadius: 2,
                '&.Mui-selected': { bgcolor: 'rgba(11,40,99,.09)' },
                '&.Mui-selected:hover': { bgcolor: 'rgba(11,40,99,.14)' },
              }}
            >
              <ListItemText
                primary={c.title || t('assistant.untitled')}
                secondary={formatRelative(c.updated_at, i18n.language)}
                primaryTypographyProps={{ noWrap: true, fontSize: 13 }}
                secondaryTypographyProps={{ fontSize: 11 }}
              />
              <IconButton
                size="small"
                aria-label={t('assistant.delete')}
                onClick={(e) => {
                  e.stopPropagation();
                  setToDelete(c);
                }}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </ListItemButton>
          ))}
        </List>
      </Box>
      <ConfirmDialog
        open={toDelete !== null}
        title={t('assistant.deleteConversationTitle')}
        text={t('assistant.deleteConversationText', { title: toDelete?.title ?? '' })}
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      />
    </Paper>
  );
};

export default ConversationList;
