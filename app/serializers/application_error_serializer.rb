# The body of `{"error": …}` for an ApplicationError: the code, and `fields`
# and `details` only when the error has them.
class ApplicationErrorSerializer < ApplicationResource
  attributes :code
  attributes :fields, if: proc { |error| !error.fields.nil? }
  attributes :details, if: proc { |error| !error.details.nil? }
end
