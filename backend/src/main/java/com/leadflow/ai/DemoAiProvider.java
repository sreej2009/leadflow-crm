package com.leadflow.ai;

import com.leadflow.ai.LeadContext.OpenFollowUp;
import com.leadflow.domain.LeadStage;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Built-in, deterministic assistant used when no AI provider is configured. It applies simple CRM rules
 * to the real lead context (stage, follow-ups, history, value) so the feature is demonstrable without a
 * network call or API key. Responses are always labelled as demo output in the API and UI.
 */
@Component
public class DemoAiProvider implements AiProvider {

    @Override
    public String id() {
        return "demo";
    }

    @Override
    public boolean live() {
        return false;
    }

    @Override
    public AiOutput generate(AiRequest request) {
        LeadContext c = request.context();
        return switch (request.task()) {
            case NEXT_STEP -> nextStep(c);
            case FOLLOW_UP_EMAIL -> email(c);
            case WHATSAPP_MESSAGE -> whatsapp(c);
            case WHATSAPP_SHORTER -> shorter(c);
            case WHATSAPP_PROFESSIONAL -> professional(c);
            case WHATSAPP_PROPOSAL -> proposal(c);
            case WHATSAPP_OVERDUE -> overdue(c);
        };
    }

    // ---------------------------------------------------------------- next step

    private AiOutput nextStep(LeadContext c) {
        OpenFollowUp overdue = c.openFollowUps().stream().filter(f -> f.daysOverdue() > 0).findFirst().orElse(null);
        String headline;
        List<String> actions = new ArrayList<>();

        if (c.stage() == LeadStage.WON) {
            headline = "Kick off delivery for " + c.company();
            actions.add("Schedule the kickoff call and work through the project checklist.");
            actions.add("Send a thank-you note to " + c.firstName() + " confirming next steps.");
        } else if (c.stage() == LeadStage.LOST) {
            headline = "No action needed now — plan a check-in in 3–6 months";
            actions.add("Note what would change the outcome" + (c.lostReason() != null ? " (lost because: " + c.lostReason() + ")" : "") + ".");
            actions.add("Set a long-term reminder if the situation may change.");
        } else if (overdue != null) {
            headline = "Clear the overdue follow-up first: \"" + overdue.title() + "\"";
            actions.add("It is " + overdue.daysOverdue() + " day(s) overdue — contact " + c.firstName() + " today.");
            actions.add("Mark it done or reschedule it so the follow-up list stays accurate.");
        } else {
            switch (c.stage()) {
                case NEW -> {
                    headline = "Make first contact with " + c.firstName();
                    actions.add("Call or email to confirm interest and the right point of contact.");
                    actions.add("Move the lead to Contacted once you've spoken.");
                }
                case CONTACTED -> {
                    headline = "Qualify the opportunity";
                    actions.add("Confirm budget, decision maker and timeline with " + c.firstName() + ".");
                    actions.add("Move to Qualified when all three are confirmed.");
                }
                case QUALIFIED -> {
                    headline = "Prepare and send a proposal";
                    actions.add("Scope the work" + (c.expectedValue().signum() > 0 ? " around the expected " + c.expectedValueText() : "") + ".");
                    actions.add("Send the proposal and move the lead to Proposal Sent.");
                }
                default -> { // PROPOSAL_SENT
                    headline = "Chase a decision on the proposal";
                    actions.add("Ask " + c.firstName() + " for feedback and any open questions.");
                    actions.add("Propose a short call this week to agree the next step.");
                }
            }
        }
        if (c.stage() != LeadStage.WON && c.stage() != LeadStage.LOST) {
            if (c.openFollowUps().isEmpty()) actions.add("Schedule a follow-up — this lead has none open.");
            if (c.expectedValue().signum() <= 0) actions.add("Set an expected deal value (required before it can be Won).");
        }

        StringBuilder why = new StringBuilder();
        why.append("• Stage: ").append(c.stage().label()).append(c.daysInStage() != null ? " for " + c.daysInStage() + " day(s)" : "").append('\n');
        why.append("• Expected deal value: ").append(c.expectedValueText()).append('\n');
        long overdueCount = c.openFollowUps().stream().filter(f -> f.daysOverdue() > 0).count();
        why.append("• Open follow-ups: ").append(c.openFollowUps().size())
                .append(overdueCount > 0 ? " (" + overdueCount + " overdue)" : "").append('\n');
        if (!c.completedFollowUps().isEmpty()) why.append("• Last completed: ").append(c.completedFollowUps().get(0)).append('\n');

        StringBuilder body = new StringBuilder("Why\n").append(why).append("\nSuggested actions\n");
        for (int i = 0; i < actions.size(); i++) body.append(i + 1).append(". ").append(actions.get(i)).append('\n');
        return new AiOutput(headline, null, body.toString().trim());
    }

    // ---------------------------------------------------------------- email

    private AiOutput email(LeadContext c) {
        String subject;
        String middle;
        switch (c.stage()) {
            case NEW -> {
                subject = "Introduction — " + c.company();
                middle = "I'd love to learn a little more about what " + c.company()
                        + " is looking for and share how we've helped similar teams. Would you have 20 minutes for a quick call this week?";
            }
            case CONTACTED -> {
                subject = "Following up on our conversation";
                middle = "Thanks again for taking the time to speak with me. To make sure we put forward the right solution, "
                        + "could you share your timeline and who else will be involved in the decision?";
            }
            case QUALIFIED -> {
                subject = "Next steps for " + c.company();
                middle = "Based on what you've shared, I'm putting together a proposal tailored to your needs. "
                        + "Is there anything else you'd like me to include before I send it over?";
            }
            case PROPOSAL_SENT -> {
                subject = "Checking in on our proposal";
                middle = "I wanted to check whether you've had a chance to review the proposal and whether any questions have come up. "
                        + "I'm happy to walk through it together on a short call.";
            }
            case WON -> {
                subject = "Welcome aboard — next steps";
                middle = "We're delighted to be working with " + c.company() + ". I'll be in touch shortly to schedule our kickoff call "
                        + "and confirm the requirements.";
            }
            default -> {
                subject = "Keeping in touch";
                middle = "I understand the timing wasn't right for " + c.company() + ". If anything changes, I'd be glad to pick the conversation back up.";
            }
        }
        String reference = c.openFollowUps().isEmpty() ? "" : "\n\n(Related follow-up: " + c.openFollowUps().get(0).title() + ")";
        String body = "Hi " + c.firstName() + ",\n\n" + middle + "\n\nBest regards,\n" + c.ownerName() + reference;
        return new AiOutput("Follow-up email draft", subject, body);
    }

    // ---------------------------------------------------------------- WhatsApp

    private AiOutput whatsapp(LeadContext c) {
        String text = switch (c.stage()) {
            case NEW -> "Hi " + c.firstName() + ", this is " + c.ownerName() + ". Thanks for your interest! Would a quick call this week work to understand what " + c.company() + " needs?";
            case CONTACTED -> "Hi " + c.firstName() + ", great speaking with you. Could you share your timeline and who else is involved in the decision? Thanks! — " + c.ownerName();
            case QUALIFIED -> "Hi " + c.firstName() + ", I'm preparing your proposal now. Anything else you'd like me to include? — " + c.ownerName();
            case PROPOSAL_SENT -> "Hi " + c.firstName() + ", just checking whether you had a chance to look at the proposal. Happy to jump on a quick call if that helps. — " + c.ownerName();
            case WON -> "Hi " + c.firstName() + ", welcome aboard! I'll share the kickoff call details shortly. — " + c.ownerName();
            case LOST -> "Hi " + c.firstName() + ", thanks for considering us. If anything changes, I'm always happy to help. — " + c.ownerName();
        };
        return new AiOutput("WhatsApp message draft", null, text);
    }

    // ---------------------------------------------------------------- WhatsApp variants
    // The demo provider can't rewrite free text like a model, so "shorter"/"professional" are
    // regenerated from the lead context and say so in the title. A live model also receives the draft.

    private static String topic(LeadContext c) {
        return switch (c.stage()) {
            case NEW -> "your enquiry";
            case CONTACTED -> "our recent conversation";
            case QUALIFIED -> "the proposal I'm preparing for " + c.company();
            case PROPOSAL_SENT -> "the proposal we shared for " + c.company();
            case WON -> "getting started with " + c.company();
            case LOST -> "your plans at " + c.company();
        };
    }

    private AiOutput shorter(LeadContext c) {
        return new AiOutput("Shorter version (demo: rebuilt from the lead context)", null,
                "Hi " + c.firstName() + ", quick follow-up on " + topic(c) + ". Any questions? — " + c.ownerName());
    }

    private AiOutput professional(LeadContext c) {
        return new AiOutput("Professional version (demo: rebuilt from the lead context)", null,
                "Hello " + c.firstName() + ", I hope you are well. I am following up regarding " + topic(c)
                        + ". Please let me know a convenient time to discuss the next steps. Kind regards, " + c.ownerName());
    }

    private AiOutput proposal(LeadContext c) {
        if (c.stage() != LeadStage.PROPOSAL_SENT) {
            return new AiOutput("No proposal on record (stage: " + c.stage().label() + ") — general follow-up instead", null,
                    "Hi " + c.firstName() + ", following up on " + topic(c) + ". Is there anything you need from me? — " + c.ownerName());
        }
        return new AiOutput("Proposal follow-up", null,
                "Hi " + c.firstName() + ", just following up on the proposal we shared for " + c.company()
                        + ". Please let me know if you have any questions. Happy to discuss. — " + c.ownerName());
    }

    private AiOutput overdue(LeadContext c) {
        OpenFollowUp late = c.openFollowUps().stream().filter(f -> f.daysOverdue() > 0).findFirst().orElse(null);
        if (late == null) {
            return new AiOutput("No overdue follow-up on record — gentle check-in instead", null,
                    "Hi " + c.firstName() + ", circling back on " + topic(c) + ". Is this still a priority for "
                            + c.company() + "? Happy to work around your schedule. — " + c.ownerName());
        }
        return new AiOutput("Nudge for overdue follow-up \"" + late.title() + "\" (" + late.daysOverdue() + " day(s) overdue)", null,
                "Hi " + c.firstName() + ", circling back on my earlier message about " + topic(c)
                        + ". I know things get busy — would a quick call this week work? — " + c.ownerName());
    }
}
