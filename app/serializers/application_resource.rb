# Base for API serializers, which are Alba resources. `call` returns the
# serialized hash, with string keys, for one object or an array of them.
class ApplicationResource
  include Alba::Resource

  def self.call(object) = new(object).serializable_hash
end
