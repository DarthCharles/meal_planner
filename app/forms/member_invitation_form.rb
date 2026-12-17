# Parses and validates both fields of a household invitation before any account is created.
class MemberInvitationForm
  include ActiveModel::Model

  attr_reader :email, :name

  validates :email, presence: true
  validates :email, length: { maximum: 254 }, allow_blank: true
  validates :name, presence: true, length: { maximum: 300 }
  validate :email_has_valid_format

  def initialize(email:, name:)
    @email = User.normalize_value_for(:email, email) if email.is_a?(String)
    @name = name.strip if name.is_a?(String)
  end

  private

  def email_has_valid_format
    return if email.blank?
    return if URI::MailTo::EMAIL_REGEXP.match?(email) && email.split("@").last.include?(".")

    errors.add(:email, :invalid)
  end
end
