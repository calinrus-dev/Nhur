import type { ContentMutation, FeatureHandlers } from "../social/features";
import { editEntry, moderateEntryContent, removeEntry } from "./editing";
import { likeComment, removeComment, saveComment } from "./comments";
import { removeEntryFolder, saveEntryFolder } from "./folders";
import { castVote, likeEntry } from "./reactions";
import { removeWikiCategory, removeWikiPage, reviewWikiPage, saveWikiCategory, saveWikiPage } from "./wiki";

export { canRemoveComment, COMMENT_LIMIT, commentError, commentThreads, type CommentBranch, type CommentOrder } from "./comments";
export { entryEdit } from "./editing";
export * from "./feed";
export { folderLimits, folderPath, type FolderItem } from "./folders";
export * from "./questions";
export * from "./removal";
export {
  canEditWikiPage, canManageWikiCategories, canReadWiki, canReadWikiPage, canRemoveWikiPage, canReviewWiki,
  relatedWikiPages, wikiBranch, wikiCategoryPath, wikiLimits, wikiPageError,
} from "./wiki";

export const contentHandlers: FeatureHandlers<ContentMutation> = {
  entry_folder_save: saveEntryFolder,
  entry_folder_remove: removeEntryFolder,
  entry_edit: editEntry,
  entry_remove: removeEntry,
  entry_moderate: moderateEntryContent,
  entry_like: likeEntry,
  comment_save: saveComment,
  comment_remove: removeComment,
  comment_like: likeComment,
  vote: castVote,
  wiki_category_save: saveWikiCategory,
  wiki_category_remove: removeWikiCategory,
  wiki_page_save: saveWikiPage,
  wiki_page_review: reviewWikiPage,
  wiki_page_remove: removeWikiPage,
};
