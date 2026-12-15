require "test_helper"
require "rake"

class HouseholdsTaskTest < ActiveSupport::TestCase
  setup do
    Rails.application.load_tasks unless Rake::Task.task_defined?("households:claim")
    @household = create_household
    @first = User.create!(issuer: "https://tenant.example.test/", subject: "social|first")
    @second = User.create!(issuer: @first.issuer, subject: "social|second")
  end

  test "claims the memberless household once and refuses a different user" do
    assert_output("Claimed household #{@household.id}\n") { claim(@first.issuer, @first.subject) }
    membership = @household.memberships.sole
    assert_equal [@first.id, "owner", Time.current.to_i],
      [membership.user_id, membership.role, membership.joined_at.to_i]

    assert_no_difference "Membership.count" do
      assert_output("Already owns household #{@household.id}\n") { claim(@first.issuer, @first.subject) }
      assert_output("", /No memberless household/) do
        assert_raises(SystemExit) { claim(@second.issuer, @second.subject) }
      end
    end
    assert_equal membership, @household.memberships.sole
  end

  test "requires an existing identity" do
    assert_no_difference "Membership.count" do
      assert_output("", /No user matches ISSUER and SUBJECT/) do
        assert_raises(SystemExit) { claim(@first.issuer, "social|missing") }
      end
    end
  end

  test "refuses to choose between several memberless households" do
    create_household

    assert_no_difference "Membership.count" do
      assert_output("", /Several memberless households/) do
        assert_raises(SystemExit) { claim(@first.issuer, @first.subject) }
      end
    end
  end

  test "refuses a user who already belongs to another household" do
    other = create_household
    other.memberships.create!(user: @second, role: "owner", joined_at: Time.current)
    membership = other.memberships.create!(user: @first, role: "member", joined_at: Time.current)

    assert_no_difference "Membership.count" do
      assert_output("", /User already belongs to a household/) do
        assert_raises(SystemExit) { claim(@first.issuer, @first.subject) }
      end
    end
    assert_equal membership, @first.membership
    assert_empty @household.memberships
  end

  private

  def claim(issuer, subject)
    task = Rake::Task["households:claim"]
    previous = ENV.to_h.slice("ISSUER", "SUBJECT")
    ENV.update("ISSUER" => issuer, "SUBJECT" => subject)
    task.reenable
    task.invoke
  ensure
    ENV.update("ISSUER" => previous["ISSUER"], "SUBJECT" => previous["SUBJECT"])
  end
end
