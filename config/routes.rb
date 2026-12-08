Rails.application.routes.draw do
  post "menus/generate", to: "menus#generate"
  resources :meals
  resources :menus, only: %i[index show update] do
    get :home, on: :collection
    get :summaries, on: :collection
    get :shopping_list, on: :member
    resource :shared_shopping_list, only: %i[show create] do
      patch "items/:item_id", to: "shared_shopping_lists#update_item"
    end
    patch :meal_assignments, on: :member, to: "menus#update_meal_assignments"
    get "meal_assignments/:assignment_id/replacement_candidates", on: :member, to: "menus#replacement_candidates"
    post "meal_assignments/:assignment_id/replace_with_unused_meal", on: :member, to: "menus#replace_with_unused_meal"
  end

  resources :days, only: :create
  resources :meal_types, only: :index
  resources :shopping_categories, only: :index
  resources :units, only: :index
  resources :ingredients, only: %i[index create update destroy] do
    resource :measurement_references, only: %i[show update], controller: :ingredient_measurement_references
    resource :shopping_profile, only: %i[show update destroy], controller: :ingredient_shopping_profiles
  end
end
