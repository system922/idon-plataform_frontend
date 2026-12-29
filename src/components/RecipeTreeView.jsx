// components/RecipeTreeView.jsx
import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Package, Layers } from 'react-feather';
import { formatDecimalInput } from '../utils/decimalInput';

const RecipeTreeView = ({ recipe, level = 0, onIngredientClick }) => {
  const [expanded, setExpanded] = useState(true);

  if (!recipe) return null;

  const toggleExpand = () => setExpanded(!expanded);

  return (
    <div className="recipe-tree-view" style={{ marginLeft: level * 16 }}>
      {/* Nodo del producto */}
      <div
        className="recipe-tree-node"
        style={{
          backgroundColor: level === 0 ? 'rgba(0,79,57,0.1)' : 'rgba(255,255,255,0.03)',
          borderRadius: 'var(--radius-standard)',
          cursor: 'pointer',
          fontWeight: level === 0 ? 700 : 500
        }}
        onClick={toggleExpand}
      >
        {recipe.ingredients && recipe.ingredients.length > 0 ? (
          expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />
        ) : (
          <span style={{ width: 16 }} />
        )}
        <Layers size={16} style={{ color: 'var(--info)' }} />
        <span className="recipe-tree-product">
          {recipe.product_name || `Producto #${recipe.id}`}
          {recipe.description && (
            <span className="recipe-tree-description" style={{ color: 'var(--text-muted)' }}>
              {recipe.description}
            </span>
          )}
        </span>
        <span className="recipe-tree-total-cost" style={{ color: 'var(--text-muted)' }}>
          ${formatDecimalInput(recipe.total_cost || 0)}
        </span>
        <span className="recipe-tree-yield" style={{
          color: 'var(--text-muted)',
          background: 'rgba(255,255,255,0.05)',
          borderRadius: 'var(--radius-standard)'
        }}>
          {recipe.yield_qty} {recipe.yield_unit}
        </span>
      </div>

      {/* Componentes */}
      {expanded && recipe.ingredients && (
        <div className="recipe-tree-children">
          {recipe.ingredients.map((ing, idx) => (
            <div key={ing.id || idx}>
              {ing.is_sub_recipe && ing.sub_recipe ? (
                // Producto compuesto anidado
                <RecipeTreeView 
                  recipe={ing.sub_recipe} 
                  level={level + 1}
                  onIngredientClick={onIngredientClick}
                />
              ) : (
                // Componente simple
                <div
                  className="recipe-tree-component"
                  style={{ cursor: onIngredientClick ? 'pointer' : 'default' }}
                  onClick={() => onIngredientClick?.(ing)}
                >
                  <Package size={12} style={{ color: 'var(--text-muted)' }} />
                  <span className="recipe-tree-component-name" style={{ fontWeight: 400 }}>
                    {ing.raw_material_name}
                  </span>
                  <span className="recipe-tree-quantity" style={{ color: 'var(--text-muted)' }}>
                    {ing.quantity} {ing.unit || ing.raw_material_unit}
                  </span>
                  <span className="recipe-tree-component-cost" style={{ color: 'var(--success)' }}>
                    ${formatDecimalInput(ing.total_cost || 0)}
                  </span>
                  {ing.code && (
                    <span className="recipe-tree-code" style={{
                      color: 'var(--text-muted)',
                      background: 'rgba(255,255,255,0.05)',
                      borderRadius: 'var(--radius-standard)'
                    }}>
                      {ing.code}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
          
          {/* Total del nivel */}
          <div className="recipe-tree-subtotal" style={{
            color: 'var(--text-muted)',
            borderTop: '1px solid rgba(255,255,255,0.05)',
            marginTop: 3
          }}>
            Subtotal: ${formatDecimalInput(
              recipe.ingredients.reduce((sum, i) => sum + Number(i.total_cost || 0), 0)
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default RecipeTreeView;