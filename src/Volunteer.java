public class Volunteer extends User {
    
    private boolean agreedToGuidelines;
    private int peopleHelped;

    public Volunteer(String id, String fullName, String email, String passwordSalt, String passwordHash, boolean agreedToGuidelines, int peopleHelped) {
        super(id, fullName, email, passwordSalt, passwordHash);
        this.agreedToGuidelines = agreedToGuidelines;
        this.peopleHelped = peopleHelped;
    }

    @Override
    public String getRole() {
        return "VOLUNTEER";
    }


    public boolean hasAgreedToGuidelines() {
        return agreedToGuidelines;
    }
    
    public void agreeToGuidelines() {
        agreedToGuidelines = true;
    }

    public int getPeopleHelped() {
        return peopleHelped;
    }

    public void addPersonHelped() {
        peopleHelped++;
    }

    
}
