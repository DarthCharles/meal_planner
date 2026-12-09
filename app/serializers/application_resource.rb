# Base for API serializers, which are Alba resources. `call` returns the
# serialized hash, with string keys, for one object or an array of them.
#
# Typelizer reads each serializer to generate the client's TypeScript types.
# It takes types from the model's columns for plain attributes; every block
# attribute, every amount formatted by Quantity, and every attribute of a
# serializer without a model carries a `typelize` annotation instead.
class ApplicationResource
  include Alba::Resource
  include Typelizer::DSL

  def self.call(object) = new(object).serializable_hash
end
