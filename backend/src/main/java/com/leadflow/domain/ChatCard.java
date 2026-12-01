package com.leadflow.domain;

import java.math.BigDecimal;

/**
 * Snapshot of a lead or project shared in team chat, taken when it was shared (after checking the
 * recipient may view it). Opening the card goes through the normal lead/project endpoints, which apply
 * the viewer's permissions again.
 *
 * @param type   "LEAD" or "PROJECT"
 * @param refId  the lead id or project id
 * @param leadId the lead to open (for a project: the lead it came from)
 * @param status lead stage label, or project status label
 * @param done   project checklist items done (null for leads)
 * @param total  project checklist size (null for leads)
 */
public record ChatCard(String type, Long refId, Long leadId, String title, String company, String status,
                       BigDecimal value, String ownerName, Integer done, Integer total) {
}
