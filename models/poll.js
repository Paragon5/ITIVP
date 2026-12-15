'use strict';
const { Model } = require('sequelize');

// Модель опроса для чата: вопрос и варианты ответов хранятся в JSONB
module.exports = (sequelize, DataTypes) => {
  class Poll extends Model {}

  Poll.init({
    room: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'general'
    },
    question: {
      type: DataTypes.STRING(300),
      allowNull: false
    },
    options: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: []
    },
    active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    }
  }, {
    sequelize,
    modelName: 'Poll',
    tableName: 'Polls'
  });

  return Poll;
};
