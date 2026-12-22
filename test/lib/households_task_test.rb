require "test_helper"
require "rake"

# Runs the operator tasks with real database records and stubbed Management HTTP calls.
class HouseholdsTaskTest < ActiveSupport::TestCase
  include ManagementRequests

  setup do
    Rails.application.load_tasks unless Rake::Task.task_defined?("households:purge")
    travel_to Time.utc(2026, 12, 16, 12)
  end

  teardown do
    assert_empty management_requests
  end

  test "restore unblocks the login and restores the household and account within the grace period" do
    deleted, member = account("recent", deleted_at: 29.days.ago)
    meal = create_meal("Soup", :lunch, household: deleted)
    expect_management_token
    expect_block_login member.user.subject, false

    assert_output("Restored household #{deleted.id}\n", "") do
      run_task("households:restore", id: deleted.id)
    end

    assert_nil deleted.reload.deleted_at
    assert_nil member.reload.deleted_at
    assert_nil member.user.reload.deleted_at
    assert_equal member.user.id, User.with_active_account.find(member.user.id).id
    assert Meal.exists?(meal.id)
  end

  test "restore refuses an expired household before touching Auth0" do
    expired, member = account("expired", deleted_at: 30.days.ago - 1.second)
    _, stderr = capture_io do
      assert_raises(SystemExit) { run_task("households:restore", id: expired.id) }
    end
    assert_match(/outside the restore window/, stderr)
    assert expired.reload.deleted_at
    assert member.user.reload.deleted_at
  end

  test "restore reports a missing owner before touching Auth0" do
    deleted = create_household
    deleted.update!(deleted_at: 2.days.ago)

    _, stderr = capture_io do
      assert_raises(SystemExit) { run_task("households:restore", id: deleted.id) }
    end

    assert_match(/household has no owner.*cannot be restored/, stderr)
    assert deleted.reload.deleted_at
  end

  test "restore reports a deleted owner login and leaves the household and invites in place" do
    deleted, owner = account("recent", deleted_at: 2.days.ago)
    invited_user = User.create!(issuer: AuthenticatedRequests::ISSUER, subject: "invited")
    invite = deleted.memberships.create!(user: invited_user, role: "member")
    expect_management_token
    expect_block_login owner.user.subject, false, status: Net::HTTPNotFound

    _, stderr = capture_io do
      assert_raises(SystemExit) { run_task("households:restore", id: deleted.id) }
    end

    assert_match(/owner's Auth0 login was deleted.*cannot be restored/, stderr)
    assert deleted.reload.deleted_at
    assert_equal deleted.deleted_at, owner.reload.deleted_at
    assert_equal deleted.deleted_at, owner.user.reload.deleted_at
    assert_nil invite.reload.deleted_at
    assert_nil invited_user.reload.deleted_at
  end

  test "restore can retry the unblock after a failed database write" do
    deleted, member = account("recent", deleted_at: 2.days.ago)
    expect_management_token
    expect_block_login member.user.subject, false
    failure = ->(*) { raise ActiveRecord::StatementTimeout }
    Household.stub(:transaction, failure) do
      assert_raises(ActiveRecord::StatementTimeout) { run_task("households:restore", id: deleted.id) }
    end
    assert deleted.reload.deleted_at
    assert member.reload.deleted_at
    assert member.user.reload.deleted_at

    expect_management_token
    expect_block_login member.user.subject, false
    assert_output("Restored household #{deleted.id}\n", "") do
      run_task("households:restore", id: deleted.id)
    end
    assert_nil deleted.reload.deleted_at
    assert_nil member.reload.deleted_at
    assert_nil member.user.reload.deleted_at
  end

  test "purge removes only expired households and all their linked data" do
    expired, former_owner = account("expired", deleted_at: 30.days.ago - 1.second)
    boundary, current_owner = account("boundary", deleted_at: 30.days.ago)
    active, active_owner = account("active", deleted_at: nil)
    meal = create_meal("Soup", :dinner, household: expired)
    row = add_recipe_row(meal, "Onion", 5)
    listed = create_listed_ingredient("Rice")
    answer = create_buying(listed, household: expired, buy_by: "weight")
    kept_answer = create_buying(listed, household: active, buy_by: "piece")
    menu = create_menu(household: expired)
    slot = schedule_meal(menu, meal, weekday: :monday)
    list = menu.create_shopping_list!(people_count: 1)
    item = list.items.create!(ingredient: row.ingredient, quantity: 5, unit: "g")
    invited_user = User.create!(issuer: AuthenticatedRequests::ISSUER, subject: "invited")
    invite = expired.memberships.create!(user: invited_user, role: "member")
    records = [expired, former_owner, former_owner.user, expired.setting, row.ingredient,
      row, meal, menu, slot, list, item, answer, invite, invited_user]
    expect_management_token
    [former_owner, invite].sort_by(&:id).each do |member|
      status = member == former_owner ? Net::HTTPNotFound : Net::HTTPNoContent
      expect_delete_login member.user.subject, status: status
    end

    run_task("households:purge")

    records.each { |record| assert_not record.class.exists?(record.id), "#{record.class} was left behind" }
    [boundary, current_owner, current_owner.user, active, active_owner, active_owner.user, listed, kept_answer].each do |record|
      assert record.class.exists?(record.id), "#{record.class} was purged"
    end
  end

  test "purge reports a failed household and continues before returning a failure" do
    accounts = %w[first second].map { |subject| account(subject, deleted_at: 31.days.ago) }
    first, second = accounts.sort_by { |household, _owner| household.id }
    failed, failed_owner = first
    next_household, next_owner = second
    expect_management_token
    expect_delete_login failed_owner.user.subject, status: Net::HTTPTooManyRequests
    expect_delete_login next_owner.user.subject

    _, stderr = capture_io do
      error = assert_raises(ApplicationError) { run_task("households:purge") }
      assert_equal "account_service_unavailable", error.code
    end

    assert_equal "Household #{failed.id}: purge failed (account_service_unavailable)\n", stderr
    assert Household.exists?(failed.id)
    assert User.exists?(failed_owner.user_id)
    assert_not Household.exists?(next_household.id)
    assert_not User.exists?(next_owner.user_id)
  end

  private

  def account(subject, deleted_at:)
    record = create_household(name: subject)
    user = User.create!(issuer: AuthenticatedRequests::ISSUER, subject: subject, deleted_at: deleted_at)
    membership = record.memberships.create!(user: user, role: "owner", joined_at: 2.months.ago, deleted_at: deleted_at)
    record.update!(deleted_at: deleted_at)
    [record, membership]
  end

  def run_task(name, id: nil)
    original_id = ENV["ID"]
    ENV["ID"] = id
    client = Auth0ManagementClient.send(:new)
    http = Object.new
    receive = method(:get_management_response)
    http.define_singleton_method(:request) { |request| receive.call(request) }
    start = ->(*, **, &block) { block.call(http) }
    task = Rake::Task[name]
    task.reenable

    Rails.application.config.x.stub(:auth0, -> { AuthenticatedRequests::SETTINGS }) do
      Auth0ManagementClient.stub(:instance, client) do
        Net::HTTP.stub(:start, start) { task.invoke }
      end
    end
  ensure
    ENV["ID"] = original_id
  end
end
