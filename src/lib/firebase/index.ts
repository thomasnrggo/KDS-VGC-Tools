export { firebaseApp } from "./config";
export { getFirebaseAnalytics } from "./analytics";
export { auth, signInWithGoogle, signOutUser } from "./auth";
export { db } from "./firestore";
export { createCollectionSync, pushMetaDoc, pullMetaDoc, type SyncableRecord } from "./cloudSync";
export { getSeasons, saveSeason, deleteSeason } from "./seasons";
export {
  getMeta,
  getMetaAll,
  getMetaArchetypes,
  getMetaResults,
  getMetaTeamUsage,
  getMetaTournament,
} from "./meta";
export { getPublicSets, savePublicSet, deletePublicSet } from "./publicSets";
export { getFeatureFlags, saveFeatureFlags } from "./featureFlags";
export { getLearnsetOverrides, saveLearnsetOverride } from "./learnsetOverrides";
export { getMetaSpreads, saveMetaSpread } from "./metaSpreads";
export { getExcludedEvents, setEventExcluded } from "./metaExcludedEvents";
export { getEventTitles, setEventTitle } from "./metaEventTitles";
export { getMetaImports, saveMetaImport, deleteMetaImport } from "./metaImports";
export {
  getArchetypeSamples,
  saveArchetypeSample,
  deleteArchetypeSample,
} from "./archetypeSamples";
export {
  publishSharedTeam,
  unpublishSharedTeam,
  getSharedTeam,
  publishSharedMatchup,
  unpublishSharedMatchup,
  getSharedMatchups,
  getSharedMatchup,
} from "./sharedTeams";
export {
  createGroup,
  renameGroup,
  setGroupRegulation,
  setGroupArchived,
  resetInviteCode,
  getInvite,
  joinGroup,
  removeGroupMember,
  subscribeMyGroups,
  subscribeGroupOpponents,
  subscribeGroupPlans,
  saveGroupOpponent,
  deleteGroupOpponent,
  getGroupOpponents,
  saveGroupPlan,
  deleteGroupPlan,
} from "./groups";
export {
  getRole,
  listStaff,
  setStaffRole,
  removeStaffRole,
  saveProfile,
  searchProfiles,
  type StaffMember,
  type UserProfile,
} from "./roles";
export {
  subscribeCollabTeam,
  writeCollabTeamChanges,
  getSharedPlans,
  saveSharedPlans,
  subscribeSharedPlans,
  saveSharedPlan,
  deleteSharedPlan,
  createCollabTeam,
  deleteCollabTeam,
} from "./collabTeams";
export { logTeamActivity, subscribeTeamActivity, ACTIVITY_SHOWN } from "./teamActivity";
export {
  deleteRegulation,
  getRegulationConfig,
  saveRegulation,
  setCurrentRegulation,
} from "./regulationConfig";
