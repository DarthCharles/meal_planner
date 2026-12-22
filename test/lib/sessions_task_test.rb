require "test_helper"
require "rake"

class SessionsTaskTest < ActiveSupport::TestCase
  include HouseholdAccountMembers

  setup do
    Rails.application.load_tasks unless Rake::Task.task_defined?("sessions:create")
    @membership = member("cook", role: "owner", joined_at: Time.current, email: "cook@example.test")
  end

  test "prints a cookie for the member's new session" do
    output, = capture_io { run_task(" Cook@example.test") }
    name, token = output.chomp.split("=", 2)
    assert_equal "comal_session", name
    assert_equal @membership.user_id, SessionService.new.find(token: token).user_id
  end

  test "refuses an unknown email and production" do
    assert_match(/No active account/, aborted { run_task("other@example.test") })
    Rails.stub(:env, ActiveSupport::EnvironmentInquirer.new("production")) do
      assert_match(/does not run in production/, aborted { run_task("cook@example.test") })
    end
    assert_empty Session.all
  end

  private

  def aborted(&block) = capture_io { assert_raises(SystemExit, &block) }.last

  def run_task(email)
    previous = ENV["EMAIL"]
    ENV["EMAIL"] = email
    task = Rake::Task["sessions:create"]
    task.reenable
    task.invoke
  ensure
    ENV["EMAIL"] = previous
  end
end
